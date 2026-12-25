// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Where updates come from: GitHub, or the CNB mirror (cnb.cool), which
//! mainland China reaches far faster. The mirror's latest.json names its own
//! copies of the files, so a download comes from where the check went; the
//! updater checks their signatures either way. Automatic checks both and
//! downloads from the faster one.

use std::time::{Duration, Instant};

use reqwest::Client;
use reqwest::header::RANGE;
use serde::{Deserialize, Serialize};
use tauri::Url;

/// tauri.conf.json lists this one: the chosen sources stand in for it.
const GITHUB_ENDPOINT: &str =
    "https://github.com/Moongazer-Project/Moongazer/releases/latest/download/latest.json";
/// The mirror marks a release its latest only once its files check out.
const CNB_ENDPOINT: &str =
    "https://cnb.cool/capybara_sea/moongazer/-/releases/latest/download/latest.json";
/// The installer's entry in latest.json, which the connection test samples.
const INSTALLER_TARGET: &str = "windows-x86_64";
/// How long each source's check may take when there are two, and each request
/// of a speed sample or the connection test.
pub const CHECK_TIMEOUT: Duration = Duration::from_secs(15);
/// A speed sample reads this much of a package, or what comes in time.
const SAMPLE_BYTES: u64 = 1 << 20;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Source {
    Github,
    Cnb,
}

/// The update source picked on the About page.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Route {
    Auto,
    Github,
    Cnb,
}

pub fn endpoint(source: Source) -> Url {
    let url = match source {
        Source::Github => GITHUB_ENDPOINT,
        Source::Cnb => CNB_ENDPOINT,
    };
    url.parse().expect("the endpoints are valid URLs")
}

/// The addresses to check. A build whose tauri.conf.json lists other
/// addresses than GitHub's (a test build's local server) keeps them.
pub fn endpoints(configured: &[String], route: Route) -> Vec<Url> {
    if configured != [GITHUB_ENDPOINT] {
        return configured
            .iter()
            .filter_map(|url| url.parse().ok())
            .collect();
    }
    match route {
        Route::Auto => vec![endpoint(Source::Github), endpoint(Source::Cnb)],
        Route::Github => vec![endpoint(Source::Github)],
        Route::Cnb => vec![endpoint(Source::Cnb)],
    }
}

/// Orders the releases' plain x.y.z versions, so that 0.4.10 comes after 0.4.9.
pub fn version_key(version: &str) -> Vec<u64> {
    version
        .split('.')
        .map(|part| part.parse().unwrap_or(0))
        .collect()
}

/// How fast each of `urls` downloads, sampled all at once; none for one
/// whose sample failed.
pub async fn speeds(urls: Vec<Url>) -> Vec<Option<u64>> {
    let client = match client() {
        Ok(client) => client,
        Err(err) => {
            tracing::warn!(error = %err, "no client to sample downloads");
            return vec![None; urls.len()];
        }
    };
    let tasks: Vec<_> = urls
        .into_iter()
        .map(|url| {
            let client = client.clone();
            tauri::async_runtime::spawn(async move { sample(&client, url).await })
        })
        .collect();
    let mut speeds = Vec::with_capacity(tasks.len());
    for task in tasks {
        let sampled = task.await.map_err(|err| err.to_string()).and_then(|s| s);
        if let Err(err) = &sampled {
            tracing::warn!(error = %err, "download sample failed");
        }
        speeds.push(sampled.ok());
    }
    speeds
}

/// The fastest of `speeds`: the first on a tie, none when none came through.
pub fn fastest(speeds: &[Option<u64>]) -> Option<usize> {
    let mut best: Option<(usize, u64)> = None;
    for (index, speed) in speeds.iter().enumerate() {
        if let Some(speed) = *speed
            && best.is_none_or(|(_, top)| speed > top)
        {
            best = Some((index, speed));
        }
    }
    best.map(|(index, _)| index)
}

fn client() -> Result<Client, String> {
    // reqwest is built without a crypto provider; the updater installs ring.
    let _ = rustls::crypto::ring::default_provider().install_default();
    Client::builder()
        .user_agent(crate::user_agent::moongazer())
        .timeout(CHECK_TIMEOUT)
        .build()
        .map_err(|err| err.to_string())
}

/// The source a package comes from, by its host.
pub fn source_of(url: &Url) -> Source {
    if url.host_str() == Some("cnb.cool") {
        Source::Cnb
    } else {
        Source::Github
    }
}

/// How one source answered the connection test.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Probe {
    source: Source,
    /// The newest version it names; none when its latest.json could not be read.
    version: Option<String>,
    /// How long reading its latest.json took.
    millis: Option<u64>,
    /// Bytes a second of the installer's first part, as a download would get it.
    speed: Option<u64>,
    /// Why it failed.
    error: Option<String>,
}

/// Tries both sources at once: reads each one's latest.json, then the start
/// of its installer, for how fast an update would come from it.
#[tauri::command]
pub async fn probe_update_sources() -> Vec<Probe> {
    let client = client();
    let tasks = [Source::Github, Source::Cnb].map(|source| {
        let client = client.clone();
        tauri::async_runtime::spawn(async move {
            match client {
                Ok(client) => probe(&client, source).await,
                Err(error) => Probe::failed(source, None, error),
            }
        })
    });
    let mut probes = Vec::with_capacity(tasks.len());
    for (task, source) in tasks.into_iter().zip([Source::Github, Source::Cnb]) {
        probes.push(
            task.await
                .unwrap_or_else(|err| Probe::failed(source, None, err.to_string())),
        );
    }
    tracing::info!(
        reached = probes.iter().filter(|p| p.error.is_none()).count(),
        "update sources tested"
    );
    probes
}

impl Probe {
    fn failed(source: Source, version: Option<String>, error: String) -> Self {
        Self {
            source,
            version,
            millis: None,
            speed: None,
            error: Some(error),
        }
    }
}

async fn probe(client: &Client, source: Source) -> Probe {
    let started = Instant::now();
    let (version, installer) = match manifest(client, source).await {
        Ok(found) => found,
        Err(error) => return Probe::failed(source, None, error),
    };
    let millis = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
    match sample(client, installer).await {
        Ok(speed) => Probe {
            source,
            version: Some(version),
            millis: Some(millis),
            speed: Some(speed),
            error: None,
        },
        Err(error) => Probe {
            millis: Some(millis),
            ..Probe::failed(source, Some(version), error)
        },
    }
}

/// A request's error without its address, which for a download carries a
/// long signed query.
fn describe(err: reqwest::Error) -> String {
    err.without_url().to_string()
}

/// The version latest.json names and its installer's address.
async fn manifest(client: &Client, source: Source) -> Result<(String, Url), String> {
    let json: serde_json::Value = client
        .get(endpoint(source))
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(describe)?
        .json()
        .await
        .map_err(describe)?;
    let version = json["version"]
        .as_str()
        .ok_or("latest.json has no version")?;
    let installer = json["platforms"][INSTALLER_TARGET]["url"]
        .as_str()
        .ok_or("latest.json has no installer")?
        .parse::<Url>()
        .map_err(|err| err.to_string())?;
    Ok((version.to_owned(), installer))
}

/// Bytes a second over the first part of `url`, timed from the first bytes
/// on: connecting and redirects take about as long on any source, and would
/// hide a fast one's speed in so short a sample. What came before the time
/// ran out counts too.
async fn sample(client: &Client, url: Url) -> Result<u64, String> {
    let mut response = client
        .get(url)
        .header(RANGE, format!("bytes=0-{}", SAMPLE_BYTES - 1))
        .send()
        .await
        .and_then(reqwest::Response::error_for_status)
        .map_err(describe)?;
    // Some(when the first bytes came, bytes since)
    let mut timed: Option<(Instant, u64)> = None;
    let mut total = 0u64;
    loop {
        match response.chunk().await {
            Ok(Some(chunk)) => {
                total += chunk.len() as u64;
                match timed.as_mut() {
                    None => timed = Some((Instant::now(), 0)),
                    Some((_, read)) => *read += chunk.len() as u64,
                }
                if total >= SAMPLE_BYTES {
                    break;
                }
            }
            Ok(None) => break,
            Err(err) if err.is_timeout() && total > 0 => break,
            Err(err) => return Err(describe(err)),
        }
    }
    match timed {
        Some((first, read)) if read > 0 => {
            let seconds = first.elapsed().as_secs_f64().max(0.001);
            // Whole bytes a second: a fraction of one says nothing more.
            Ok((read as f64 / seconds) as u64)
        }
        _ => Err("too little came to time".to_owned()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_release_checks_the_picked_sources() {
        let release = [GITHUB_ENDPOINT.to_owned()];
        let both = endpoints(&release, Route::Auto);
        assert_eq!(both, [endpoint(Source::Github), endpoint(Source::Cnb)]);
        assert_eq!(endpoints(&release, Route::Cnb), [endpoint(Source::Cnb)]);
        assert!(endpoints(&[], Route::Auto).is_empty());
    }

    #[test]
    fn the_newest_version_and_the_fastest_source_win() {
        assert!(version_key("0.4.10") > version_key("0.4.9"));
        assert!(version_key("0.5.0") > version_key("0.4.12"));
        assert_eq!(fastest(&[Some(300), Some(900)]), Some(1));
        assert_eq!(fastest(&[None, Some(1)]), Some(1));
        assert_eq!(fastest(&[Some(5), Some(5)]), Some(0));
        assert_eq!(fastest(&[None, None]), None);
    }

    #[test]
    fn the_release_config_lists_the_github_endpoint() {
        // Otherwise the release would keep its configured address and ignore
        // the chosen route without a word. The dev branch lists none: no updates.
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).expect("tauri.conf.json");
        let listed = &config["plugins"]["updater"]["endpoints"];
        assert!(
            *listed == serde_json::json!([GITHUB_ENDPOINT]) || *listed == serde_json::json!([]),
            "{listed}"
        );
    }

    #[test]
    fn a_build_with_its_own_address_keeps_it() {
        let local = ["http://127.0.0.1:8000/latest.json".to_owned()];
        let picked = endpoints(&local, Route::Cnb);
        assert_eq!(picked.len(), 1);
        assert_eq!(picked[0].as_str(), local[0]);
        assert_eq!(source_of(&picked[0]), Source::Github);
        assert_eq!(source_of(&endpoint(Source::Cnb)), Source::Cnb);
    }
}
