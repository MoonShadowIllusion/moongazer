// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

use std::cell::Cell;
use std::sync::Arc;

use super::*;

// Produced by the API from the fixture with marker 15 (`MAP`) and its revision with marker 16.
const A: &str = "d57d20ecc7b4bb24b6101005c8f9d4c8eeb6f6dca485109c65870bd9675bf3f3";
const B: &str = "9063b006ef91ac82f89f3c22d101d8c20d6f13148536e86d7229a02cb2ca5cc8";
const KIND: Dataset = Dataset::Spincrystals;

fn with_version(version: &str) -> String {
    let body = MAP.replace(A, version);
    if version == B {
        body.replace("[15]", "[16]")
    } else {
        body
    }
}

fn cached(version: &str) -> Cached {
    let data = serde_json::from_str::<Envelope>(&with_version(version))
        .unwrap()
        .data;
    Cached {
        checked_at: DAY,
        etag: Some("\"fixture\"".into()),
        data,
    }
}

fn listing(version: &str) -> String {
    serde_json::json!({
        "retcode":0,
        "data":{
            "maps.spincrystals":{"version":version},
            "unknown.future":{"different":"shape"},
        }
    })
    .to_string()
}

#[test]
fn version_must_describe_the_actual_fields_on_disk_and_on_the_wire() {
    let good = with_version(A);
    let map = |raw: &str| {
        serde_json::from_str::<Envelope>(raw)
            .unwrap()
            .data
            .valid(KIND)
    };
    assert!(map(&good));
    assert!(!map(&good.replace("[15]", "[16]")));
    let topics = GUIDES;
    let valid = |raw: &str| {
        serde_json::from_str::<Envelope>(raw)
            .unwrap()
            .data
            .valid(Dataset::Characters)
    };
    assert!(valid(topics));
    assert!(!valid(&topics.replace("102", "103")));
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join(KIND.file());
    store(&path, &cached(A)).unwrap();
    let damaged = fs::read_to_string(&path).unwrap().replace("[15]", "[16]");
    fs::write(&path, damaged).unwrap();
    assert!(read(&path, KIND).is_none());
}

#[test]
fn concurrent_checks_and_restart_share_the_hour() {
    tauri::async_runtime::block_on(async {
        let (url, sent) = serve("200 OK", &listing(A));
        let root = url.join("/cn/v1/").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let service = Arc::new(manifest::Service::new(
            client(),
            root.clone(),
            dir.path().into(),
        ));
        let stamp = now();
        let parallel = Arc::clone(&service);
        let check = tauri::async_runtime::spawn(async move { parallel.check(now).await });
        let other = service.check(now).await;
        assert_ne!(other, check.await.unwrap());
        assert!(
            sent.join()
                .unwrap()
                .starts_with("GET /cn/v1/manifest HTTP/1.1")
        );
        assert_eq!(service.target(KIND, None, || {}).await.as_deref(), Some(A));
        assert_eq!(service.target(Dataset::Characters, None, || {}).await, None);

        let restored = manifest::Service::new(client(), root.clone(), dir.path().into());
        assert!(!restored.check(|| stamp + 3599).await);
        assert_eq!(restored.target(KIND, None, || {}).await.as_deref(), Some(A));
        let another = manifest::Service::new(
            client(),
            root.join("/global/v1/").unwrap(),
            dir.path().into(),
        );
        assert_eq!(another.target(KIND, None, || {}).await, None);
    });
}

#[test]
fn hourly_revalidation_keeps_the_manifest_and_its_targets() {
    tauri::async_runtime::block_on(async {
        let (url, sent) = serve("304 Not Modified", "");
        let root = url.join("/restricted/v1/").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let stamp = now();
        let previous = serde_json::json!({
            "root":root.as_str(),
            "etag":"\"previous\"",
            "checked_at":stamp-3605,
            "data":{"maps.spincrystals":{"version":A}}
        });
        store(&dir.path().join("manifest.json"), &previous).unwrap();
        let service = manifest::Service::new(client(), root.clone(), dir.path().into());
        assert!(!service.check(|| stamp - 6).await);
        // A five-second response should leave a full hour of freshness on receipt.
        let mut clock = [stamp - 5, stamp].into_iter();
        assert!(service.check(|| clock.next().unwrap()).await);
        let request = sent.join().unwrap().to_lowercase();
        assert!(request.starts_with("get /restricted/v1/manifest "));
        assert!(request.contains("if-none-match: \"previous\""));
        let next = manifest::Service::new(client(), root, dir.path().into());
        assert!(!next.check(|| stamp + 3599).await);
        assert_eq!(next.target(KIND, None, || {}).await.as_deref(), Some(A));
    });
}

#[test]
fn a_newer_local_index_waits_for_the_next_manifest_before_replacing_it() {
    tauri::async_runtime::block_on(async {
        let (url, sent) = serve("200 OK", &listing(B));
        let root = url.join("/cn/v1/").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let service = manifest::Service::new(client(), root, dir.path().into());
        let stamp = now();
        assert!(service.check(|| stamp - 60).await);
        sent.join().unwrap();
        let mut local = cached(A);
        local.checked_at = stamp - 30;
        let target = service.target(KIND, Some(&local), || {}).await;
        assert!(target.is_none());
        let same = download(
            &service.client,
            url,
            KIND,
            Some(local),
            target.as_deref(),
            stamp,
        )
        .await
        .unwrap();
        assert!(same.is_none());
    });
}

#[test]
fn a_reverted_manifest_reuses_the_original_body_only_if_still_installed() {
    tauri::async_runtime::block_on(async {
        let (url, sent) = serve("200 OK", &listing(A));
        let root = url.join("/cn/v1/").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let previous = serde_json::json!({
            "root":root.as_str(),
            "etag":"\"intermediate\"",
            "checked_at":now()-3600,
            "data":{"maps.spincrystals":{"version":B}}
        });
        store(&dir.path().join("manifest.json"), &previous).unwrap();
        let service = manifest::Service::new(client(), root, dir.path().into());
        let notices = Cell::new(0);
        let notify = || notices.set(notices.get() + 1);
        let target = service.target(KIND, Some(&cached(A)), notify).await;
        assert_eq!(notices.get(), 1);
        sent.join().unwrap();
        assert_eq!(target.as_deref(), Some(A));
        let same = download(
            &service.client,
            url,
            KIND,
            Some(cached(A)),
            target.as_deref(),
            now(),
        )
        .await
        .unwrap();
        assert!(same.is_none());
        let older = with_version(A).replace("2026-12-20", "2026-12-19");
        let (url, sent) = serve("200 OK", &older);
        let target = service.target(KIND, Some(&cached(B)), notify).await;
        assert_eq!(notices.get(), 1);
        let current = download(
            &service.client,
            url,
            KIND,
            Some(cached(B)),
            target.as_deref(),
            now(),
        )
        .await
        .unwrap();
        assert_eq!(current.unwrap().data.version(), A);
        assert!(sent.join().unwrap().contains(&format!("?version={A} ")));
    });
}

#[test]
fn changed_manifest_bypasses_the_day_limit_without_marking_a_stale_body_current() {
    tauri::async_runtime::block_on(async {
        let client = client();
        let original = cached(A);
        let (url, sent) = serve("200 OK", &with_version(B));
        let next = download(&client, url.clone(), KIND, Some(original), Some(B), DAY + 1)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(next.data.version(), B);
        assert!(
            sent.join()
                .unwrap()
                .starts_with(&format!("GET /cn/v1/maps/spincrystals?version={B} "))
        );
        // A disconnected origin makes an unintended download fail the test.
        let same = download(&client, url, KIND, Some(next), Some(B), DAY * 3)
            .await
            .unwrap();
        assert!(same.is_none());
        for (status, body) in [("304 Not Modified", ""), ("200 OK", &with_version(A))] {
            let (url, sent) = serve(status, body);
            assert!(
                download(&client, url, KIND, Some(cached(A)), Some(B), DAY + 2)
                    .await
                    .is_err()
            );
            assert!(
                sent.join()
                    .unwrap()
                    .to_lowercase()
                    .contains("if-none-match: \"fixture\"")
            );
        }
        let older = with_version(B).replace("2026-12-20", "2026-12-19");
        let (url, sent) = serve("200 OK", &older);
        assert!(
            download(&client, url, KIND, Some(cached(A)), None, DAY * 2)
                .await
                .is_err()
        );
        sent.join().unwrap();
    });
}

#[test]
fn a_download_retained_in_memory_takes_precedence_over_the_disk_copy() {
    tauri::async_runtime::block_on(async {
        let (url, sent) = serve("200 OK", &with_version(B));
        let root = url.join("/cn/v1/").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(KIND.file());
        store(&path, &cached(A)).unwrap();
        store(
            &dir.path().join("manifest.json"),
            &serde_json::json!({
                "root": root.as_str(),
                "etag": null,
                "checked_at": now(),
                "data": {"maps.spincrystals": {"version": B}}
            }),
        )
        .unwrap();
        let service = manifest::Service::new(client(), root, dir.path().into());
        let first = load_index(&service, Some(&path), KIND, false, || {})
            .await
            .ok()
            .flatten()
            .unwrap();
        assert_eq!(first.version(), A);
        // Use a directory as the target so saving the response must fail.
        let blocked = dir.path().join("blocked");
        fs::create_dir(&blocked).unwrap();
        let latest = load_index(&service, Some(&blocked), KIND, true, || {})
            .await
            .ok()
            .flatten()
            .unwrap();
        assert_eq!(latest.version(), B);
        sent.join().unwrap();
        assert_eq!(read(&path, KIND).unwrap().data.version(), A);
        let installed = load_index(&service, Some(&path), KIND, false, || {})
            .await
            .ok()
            .flatten()
            .unwrap();
        assert_eq!(installed.version(), B);
        assert!(
            load_index(&service, Some(&path), KIND, true, || {})
                .await
                .ok()
                .is_some_and(|index| index.is_none())
        );
        // The refresh saved the copy the failed write left only in memory.
        assert_eq!(read(&path, KIND).unwrap().data.version(), B);
    });
}

#[test]
fn unavailable_or_invalid_manifest_leaves_pages_without_a_target() {
    tauri::async_runtime::block_on(async {
        for (status, body) in [
            ("404 Not Found", ""),
            ("200 OK", &listing("not-a-version")),
            ("304 Not Modified", ""),
        ] {
            let (url, sent) = serve(status, body);
            let dir = tempfile::tempdir().unwrap();
            let service =
                manifest::Service::new(client(), url.join("/cn/v1/").unwrap(), dir.path().into());
            assert!(service.check(now).await);
            sent.join().unwrap();
            assert!(
                service
                    .target(KIND, Some(&cached(A)), || {})
                    .await
                    .is_none()
            );
            assert!(!dir.path().join("manifest.json").exists());
        }
    });
}

#[test]
fn without_a_local_copy_a_body_newer_than_the_manifest_is_kept() {
    tauri::async_runtime::block_on(async {
        let (url, sent) = serve("200 OK", &with_version(B));
        let first = download(&client(), url, KIND, None, Some(A), DAY)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(first.data.version(), B);
        assert!(sent.join().unwrap().contains(&format!("?version={A} ")));
    });
}
