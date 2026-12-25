// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

use std::io::{BufRead, BufReader};
use std::net::TcpListener;
use std::thread;
use std::time::Duration;

use super::*;

mod gear;
mod manifest_checks;

const MAP: &str = r#"{"retcode":0,"message":"OK","data":{"updated_at":"2026-12-20T00:00:00Z","game_version":"7.3","version":"d57d20ecc7b4bb24b6101005c8f9d4c8eeb6f6dca485109c65870bd9675bf3f3","markers":{"101":[15],"307":[17,23]}}}"#;
const GUIDES: &str = r#"{"retcode":0,"data":{"updated_at":"2026-12-20T00:00:00Z","version":"c5cdda1e02ce8ec2272c39229b3a30e4a65d0eaa8306ece58c3cf859806dd948","guides":{"10001":{"miyoushe_id":"102","hoyolab_id":null}}}}"#;

#[test]
fn every_public_index_uses_the_same_https_root() {
    let root = Url::parse(API_ROOT).unwrap();
    assert_eq!(root.scheme(), "https");
    assert!(root.host_str().is_some());
    assert!(root.username().is_empty() && root.password().is_none());
    assert!(root.query().is_none() && root.fragment().is_none());
    for (suffix, path) in [
        ("manifest", "/global/v1/manifest"),
        (
            Dataset::Spincrystals.suffix(),
            "/global/v1/maps/spincrystals",
        ),
        (Dataset::Characters.suffix(), "/global/v1/guides/characters"),
        (Dataset::Gear.suffix(), "/global/v1/gear/presets"),
    ] {
        let url = root.join(suffix).unwrap();
        assert_eq!(url.origin(), root.origin());
        assert_eq!(url.path(), path);
    }
}

#[test]
fn fixed_guide_urls_only() {
    assert!(
        topic_url(GuideSite::Miyoushe, "123")
            .unwrap()
            .contains("/39/123?")
    );
    assert!(
        topic_url(GuideSite::Hoyolab, "abc-42")
            .unwrap()
            .ends_with("guide_id=abc-42")
    );
    for bad in ["", "a&query", "//example.invalid", "..", "%2f"] {
        assert!(topic_url(GuideSite::Miyoushe, bad).is_none());
    }
}

#[test]
fn invalid_indexes_never_replace_cached_data() {
    let valid = |raw: &str, kind| {
        serde_json::from_str::<Envelope>(raw).is_ok_and(|r| r.retcode == 0 && r.data.valid(kind))
    };
    assert!(valid(MAP, Dataset::Spincrystals));
    assert!(valid(GUIDES, Dataset::Characters));
    assert!(!valid(GUIDES, Dataset::Spincrystals));
    for bad in ["[]", "[0]", "[17,17]", "[15,17]", "[23,17]", "[4294967296]"] {
        assert!(!valid(&MAP.replace("[17,23]", bad), Dataset::Spincrystals));
    }
    assert!(!valid(
        &GUIDES.replace("\"102\"", "null"),
        Dataset::Characters
    ));
    assert!(!valid(&GUIDES.replace("102", "/bad"), Dataset::Characters));
    assert!(!valid(
        &MAP.replace("2026-12-20", "invalid"),
        Dataset::Spincrystals
    ));
}

fn serve(status: &str, body: &str) -> (Url, thread::JoinHandle<String>) {
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = Url::parse(&format!(
        "http://{}/cn/v1/maps/spincrystals",
        server.local_addr().unwrap()
    ))
    .unwrap();
    let reply = format!(
        "HTTP/1.1 {status}\r\nETag: \"fixture\"\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let handle = thread::spawn(move || {
        let (mut socket, _) = server.accept().unwrap();
        let request = BufReader::new(&socket)
            .lines()
            .map_while(Result::ok)
            .take_while(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n");
        socket.write_all(reply.as_bytes()).unwrap();
        request
    });
    (url, handle)
}

fn client() -> Client {
    let _ = rustls::crypto::ring::default_provider().install_default();
    Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(5))
        .build()
        .unwrap()
}

#[test]
fn etag_revalidation_and_offline_cache() {
    tauri::async_runtime::block_on(async {
        let client = client();
        let kind = Dataset::Spincrystals;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(kind.file());
        assert!(read(&path, kind).is_none());
        let (url, sent) = serve("200 OK", MAP);
        let first = download(&client, url.clone(), kind, None, None, DAY)
            .await
            .unwrap()
            .unwrap();
        assert!(
            sent.join()
                .unwrap()
                .starts_with("GET /cn/v1/maps/spincrystals HTTP/1.1")
        );
        store(&path, &first).unwrap();
        let fresh = download(
            &client,
            url.clone(),
            kind,
            read(&path, kind),
            None,
            DAY + 10,
        )
        .await
        .unwrap();
        assert!(fresh.is_none());
        assert!(
            download(&client, url, kind, read(&path, kind), None, DAY * 2)
                .await
                .is_err()
        );
        for (status, body) in [
            ("503 Unavailable", ""),
            ("200 OK", "{}"),
            ("200 OK", GUIDES),
        ] {
            let (url, sent) = serve(status, body);
            assert!(
                download(&client, url, kind, read(&path, kind), None, DAY * 2)
                    .await
                    .is_err()
            );
            sent.join().unwrap();
            assert_eq!(read(&path, kind).unwrap().checked_at, DAY);
        }
        let (url, sent) = serve("304 Not Modified", "");
        let current = download(&client, url, kind, read(&path, kind), None, DAY * 2)
            .await
            .unwrap()
            .unwrap();
        assert!(
            sent.join()
                .unwrap()
                .to_lowercase()
                .contains("if-none-match: \"fixture\"")
        );
        store(&path, &current).unwrap();
        assert_eq!(read(&path, kind).unwrap().checked_at, DAY * 2);
        assert!(read(&path, Dataset::Characters).is_none());
    });
}

/// Only use a loopback fixture with synthetic entries.
#[test]
#[ignore = "requires the Moongazer-API fixture on MOONGAZER_TEST_API_PORT"]
fn local_service_contract() {
    let port: u16 = std::env::var("MOONGAZER_TEST_API_PORT")
        .unwrap()
        .parse()
        .unwrap();
    tauri::async_runtime::block_on(async {
        let client = client();
        for region in ["global", "cn", "restricted"] {
            let root = Url::parse(&format!("http://127.0.0.1:{port}/{region}/v1/")).unwrap();
            let dir = tempfile::tempdir().unwrap();
            let service = manifest::Service::new(client.clone(), root.clone(), dir.path().into());
            assert!(service.check(now).await);
            for kind in [Dataset::Spincrystals, Dataset::Characters, Dataset::Gear] {
                let expected = service.target(kind, None, || {}).await.unwrap();
                let url = root.join(kind.suffix()).unwrap();
                let current = download(&client, url.clone(), kind, None, Some(&expected), now())
                    .await
                    .unwrap()
                    .unwrap();
                assert!(current.data.valid(kind));
                assert!(current.etag.is_some());
                assert_eq!(current.data.version(), expected);
                let stamp = current.checked_at;
                let same = download(
                    &client,
                    url,
                    kind,
                    Some(current),
                    Some(&expected),
                    stamp + DAY,
                )
                .await
                .unwrap();
                assert!(same.is_none());
            }
        }
    });
}
