//! Waiting for a registry key, or anything under it, to change (RegNotifyChangeKeyValue), so a
//! poll can leave the key alone until Windows says it was written.

use windows::{
    core::HSTRING,
    Win32::System::Registry::{
        RegCloseKey, RegNotifyChangeKeyValue, RegOpenKeyExW, HKEY, KEY_NOTIFY, REG_NOTIFY_CHANGE_LAST_SET,
        REG_NOTIFY_CHANGE_NAME, REG_NOTIFY_THREAD_AGNOSTIC,
    },
};

use super::signal::Signal;

/// A watch on a key and its whole subtree: subkeys added or removed, and values written.
pub(crate) struct KeyWatch {
    key: HKEY,
    changed: Signal,
}

impl KeyWatch {
    /// `None` when the key does not exist or cannot be watched.
    pub(crate) fn subtree(root: HKEY, subkey: &str) -> Option<Self> {
        let changed = Signal::new().ok()?;
        let mut key = HKEY::default();
        // SAFETY: the subkey is NUL-terminated and the output key pointer is writable.
        unsafe { RegOpenKeyExW(root, &HSTRING::from(subkey), None, KEY_NOTIFY, &mut key) }.ok().ok()?;
        let watch = Self { key, changed };
        watch.arm().then_some(watch)
    }

    /// Set once per `arm` when something under the key changed.
    pub(crate) fn changed(&self) -> &Signal {
        &self.changed
    }

    /// Asks for the next change: one request reports one change. False when the key can no
    /// longer be watched (it was deleted).
    pub(crate) fn arm(&self) -> bool {
        let filter = REG_NOTIFY_CHANGE_NAME | REG_NOTIFY_CHANGE_LAST_SET | REG_NOTIFY_THREAD_AGNOSTIC;
        // SAFETY: the key is open with KEY_NOTIFY and the event is live; both outlive the request,
        // which closing the key cancels. Asynchronous: the call returns at once.
        unsafe { RegNotifyChangeKeyValue(self.key, true, filter, Some(self.changed.handle()), true) }.is_ok()
    }
}

impl Drop for KeyWatch {
    fn drop(&mut self) {
        // SAFETY: the key was opened by `subtree` and is closed only here.
        let _ = unsafe { RegCloseKey(self.key) };
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::win32::{registry, signal::wait_any};
    use std::time::Duration;
    use windows::Win32::System::Registry::{RegDeleteKeyW, RegDeleteTreeW, HKEY_CURRENT_USER};

    /// Removes a key this test made, with everything under it.
    fn remove(subkey: &str) {
        let subkey = HSTRING::from(subkey);
        // SAFETY: the subkey is NUL-terminated; both calls only name a key under HKEY_CURRENT_USER.
        unsafe {
            let _ = RegDeleteTreeW(HKEY_CURRENT_USER, &subkey);
            let _ = RegDeleteKeyW(HKEY_CURRENT_USER, &subkey);
        }
    }

    #[test]
    fn a_value_written_below_the_key_sets_the_signal_once_per_request() {
        let key = format!(r"Software\FlyIslandTests\key-watch-{}", std::process::id());
        let child = format!(r"{key}\child");
        registry::write_string(HKEY_CURRENT_USER, &child, "value", "one").unwrap();
        let watch = KeyWatch::subtree(HKEY_CURRENT_USER, &key).unwrap();
        assert_eq!(wait_any(&[watch.changed()], Duration::from_millis(20)), None);

        registry::write_string(HKEY_CURRENT_USER, &child, "value", "two").unwrap();
        assert_eq!(wait_any(&[watch.changed()], Duration::from_secs(5)), Some(0));
        assert_eq!(wait_any(&[watch.changed()], Duration::from_millis(20)), None);

        assert!(watch.arm());
        registry::write_string(HKEY_CURRENT_USER, &child, "value", "three").unwrap();
        assert_eq!(wait_any(&[watch.changed()], Duration::from_secs(5)), Some(0));

        drop(watch);
        remove(&key);
        // The shared parent goes only once no other run of the test has a key in it.
        if registry::subkeys(HKEY_CURRENT_USER, r"Software\FlyIslandTests").is_empty() {
            remove(r"Software\FlyIslandTests");
        }
        assert!(KeyWatch::subtree(HKEY_CURRENT_USER, r"Software\FlyIslandTests\no-such-key").is_none());
    }
}
