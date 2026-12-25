// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

use super::*;

/// The sample Moongazer-API tests its hash with as well: made up, with keys out of order, text
/// that is not ASCII and a field this app does not know.
const PRESETS: &str = r#"{"FakeHero":[{"id":"fake-001","set":"FakeSet","role":"damage",
"entry":"\u793a\u4f8b\u4f24\u5bb3\u00b7\u300c\u6ee1\u300d",
"mains":{"sands":["atk_"],"goblet":["pyro_dmg_","atk_"],"circlet":["critRate_","critDMG_"]},
"erFloor":120,"erFloorAt":[{"constellation":4,"erFloor":110},{"constellation":6}],
"weights":{"cpct":100,"cdmg":100,"atk":75},
"futureField":{"\u8bf4\u660e":"\u4ee5\u540e\u7684\u5b57\u6bb5","b":[2,1],"a":null}},
{"id":"fake-002","set":"OtherSet",
"mains":{"sands":["enerRech_"],"goblet":["hp_"],"circlet":["heal_"]},
"weights":{"hp":100,"heal":0}}],
"AnotherHero":[{"id":"fake-003","set":"FakeSet",
"mains":{"sands":["def_"],"goblet":["geo_dmg_"],"circlet":["critDMG_"]},
"weights":{"def":100}}]}"#;
const VERSION: &str = "82382e72d1057e53c6405a143770eba38baeec019854443404480c3676d88405";
const KIND: Dataset = Dataset::Gear;

fn body() -> String {
    format!(
        r#"{{"retcode":0,"message":"OK","data":{{"version":"{VERSION}","updated_at":"2026-12-23T00:00:00Z","presets":{PRESETS}}}}}"#
    )
}

fn index(raw: &str) -> Index {
    serde_json::from_str::<Envelope>(raw).unwrap().data
}

fn service(root: &Url, dir: &Path, listed: &serde_json::Value) -> manifest::Service {
    store(
        &dir.join("manifest.json"),
        &serde_json::json!({
            "root": root.as_str(), "etag": null, "checked_at": now(), "data": listed,
        }),
    )
    .unwrap();
    manifest::Service::new(client(), root.clone(), dir.into())
}

#[test]
fn the_version_covers_all_the_server_sent() {
    let raw = body();
    assert!(index(&raw).valid(KIND));
    assert!(!index(&raw).valid(Dataset::Characters));
    for (from, to) in [
        ("\"b\":[2,1]", "\"b\":[1,2]"),
        ("\"futureField\"", "\"otherField\""),
        ("\"erFloor\":120", "\"erFloor\":121"),
        ("\\u6ee1", "\\u7a7a"),
    ] {
        assert!(!index(&raw.replace(from, to)).valid(KIND));
    }
    assert!(!index(&raw.replace(PRESETS, "{}")).valid(KIND));
    // The page and the cache get every field too.
    let kept = serde_json::to_value(index(&raw)).unwrap();
    let sent = serde_json::from_str::<serde_json::Value>(PRESETS).unwrap();
    assert!(kept["presets"] == sent);
}

#[test]
fn a_bad_body_replaces_neither_the_cache_nor_the_copy_in_use() {
    tauri::async_runtime::block_on(async {
        let (url, sent) = serve("200 OK", &body());
        let root = url.join("/global/v1/").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(KIND.file());
        let listed = serde_json::json!({ "gear.presets": { "version": VERSION } });
        let first = service(&root, dir.path(), &listed);
        let latest = load_index(&first, Some(&path), KIND, true, || {}).await;
        assert!(latest.ok().flatten().is_some());
        assert!(
            sent.join()
                .unwrap()
                .starts_with(&format!("GET /global/v1/gear/presets?version={VERSION} "))
        );
        assert_eq!(read(&path, KIND).unwrap().data.version(), VERSION);

        let (url, sent) = serve("200 OK", &body().replace("\"atk\":75", "\"atk\":50"));
        let next = "0".repeat(64);
        let listed = serde_json::json!({ "gear.presets": { "version": next } });
        let second = service(&url.join("/global/v1/").unwrap(), dir.path(), &listed);
        assert!(
            load_index(&second, Some(&path), KIND, true, || {})
                .await
                .is_err()
        );
        sent.join().unwrap();
        let held = load_index(&second, Some(&path), KIND, false, || {}).await;
        assert_eq!(held.ok().flatten().unwrap().version(), VERSION);
        assert_eq!(read(&path, KIND).unwrap().data.version(), VERSION);
    });
}

#[test]
fn the_manifest_file_keeps_entries_this_version_does_not_know() {
    tauri::async_runtime::block_on(async {
        let listed = serde_json::json!({
            "gear.presets": { "version": VERSION },
            "future.index": { "version": VERSION, "more": [1] },
        });
        let body = serde_json::json!({ "retcode": 0, "message": "OK", "data": listed });
        let (url, sent) = serve("200 OK", &body.to_string());
        let dir = tempfile::tempdir().unwrap();
        let root = url.join("/global/v1/").unwrap();
        let service = manifest::Service::new(client(), root, dir.path().into());
        assert!(service.check(now).await);
        sent.join().unwrap();
        let file = fs::read(dir.path().join("manifest.json")).unwrap();
        let file = serde_json::from_slice::<serde_json::Value>(&file).unwrap();
        assert_eq!(file["data"]["future.index"], listed["future.index"]);
        assert_eq!(file["data"]["gear.presets"], listed["gear.presets"]);
    });
}

#[test]
fn a_server_that_does_not_list_them_is_not_asked() {
    tauri::async_runtime::block_on(async {
        // Nothing answers here, so a request would fail.
        let root = Url::parse("http://127.0.0.1:9/global/v1/").unwrap();
        let dir = tempfile::tempdir().unwrap();
        let listed = serde_json::json!({ "maps.spincrystals": { "version": VERSION } });
        let service = service(&root, dir.path(), &listed);
        let path = dir.path().join(KIND.file());
        let none = load_index(&service, Some(&path), KIND, true, || {}).await;
        assert!(none.is_ok_and(|index| index.is_none()));
        let listed = load_index(&service, None, Dataset::Spincrystals, true, || {}).await;
        assert!(listed.is_err());
    });
}
