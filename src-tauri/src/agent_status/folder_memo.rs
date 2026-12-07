//! Vibe Island fork: what was read from a folder, kept until the folder changes. The session
//! list is asked for every second, and each time it opened the same small files again (saved
//! notifications, session records, Claude Code's registry of sessions): about twenty opens a
//! second, most of the island's idle processor time. A change notification on the folder
//! (tree_watch.rs) now says when to read again; without one, what was read is kept `MAX_AGE`
//! at most, in case a notification was missed.

use std::{
    path::{Path, PathBuf},
    sync::{Mutex, PoisonError},
    time::{Duration, Instant},
};

use crate::win32::tree_watch::TreeWatch;

const MAX_AGE: Duration = Duration::from_secs(10);
/// Folders remembered at once: the user's own, a remote mirror or two, test folders in tests.
const MAX_FOLDERS: usize = 4;

struct Slot<T> {
    dir: PathBuf,
    watch: Option<TreeWatch>,
    read_at: Instant,
    value: T,
}

pub(super) struct FolderMemo<T> {
    slots: Mutex<Vec<Slot<T>>>,
}

impl<T> FolderMemo<T> {
    pub(super) const fn new() -> Self {
        Self { slots: Mutex::new(Vec::new()) }
    }

    /// Runs `on` with what `read` made of `dir`. `read` runs again only when something under
    /// `dir` changed since, when the folder cannot be watched, or after `MAX_AGE`.
    pub(super) fn with<R>(&self, dir: &Path, read: impl FnOnce(&Path) -> T, on: impl FnOnce(&mut T) -> R) -> R {
        let mut slots = self.slots.lock().unwrap_or_else(PoisonError::into_inner);
        let index = match slots.iter().position(|slot| slot.dir == dir) {
            Some(index) => {
                let slot = &mut slots[index];
                let state = slot.watch.as_mut().and_then(TreeWatch::take_changed);
                if state != Some(false) || slot.read_at.elapsed() >= MAX_AGE {
                    // A watch that fired is armed again; one that broke or never was is made
                    // anew, before reading, so a change made during the read is seen next time.
                    if state.is_none() {
                        slot.watch = TreeWatch::new(dir);
                    }
                    slot.value = read(dir);
                    slot.read_at = Instant::now();
                }
                index
            }
            None => {
                if slots.len() >= MAX_FOLDERS {
                    slots.remove(0);
                }
                let watch = TreeWatch::new(dir);
                slots.push(Slot { dir: dir.to_path_buf(), watch, read_at: Instant::now(), value: read(dir) });
                slots.len() - 1
            }
        };
        on(&mut slots[index].value)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{cell::Cell, fs};

    fn count(dir: &Path) -> usize {
        fs::read_dir(dir).map(Iterator::count).unwrap_or(0)
    }

    #[test]
    fn reads_again_only_after_the_folder_changed() {
        let dir = std::env::temp_dir().join(format!("fly-island-folder-memo-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let memo = FolderMemo::new();
        let reads = Cell::new(0);
        let files = |memo: &FolderMemo<usize>| {
            memo.with(&dir, |dir| { reads.set(reads.get() + 1); count(dir) }, |files| *files)
        };
        assert_eq!((files(&memo), reads.get()), (0, 1));
        assert_eq!((files(&memo), reads.get()), (0, 1));

        fs::write(dir.join("one.json"), "{}").unwrap();
        assert_eq!(files(&memo), 1);
        // One change can fire the watch more than once: read until it settles.
        let settled = (0..16).map(|_| { files(&memo); reads.get() }).last().unwrap();
        assert_eq!((files(&memo), reads.get()), (1, settled));

        fs::remove_file(dir.join("one.json")).unwrap();
        assert_eq!(files(&memo), 0);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_folder_that_is_not_there_is_read_every_time() {
        let dir = std::env::temp_dir().join(format!("fly-island-folder-memo-missing-{}", std::process::id()));
        let memo = FolderMemo::new();
        let reads = Cell::new(0);
        for _ in 0..3 {
            memo.with(&dir, |dir| { reads.set(reads.get() + 1); count(dir) }, |files| *files);
        }
        assert_eq!(reads.get(), 3);
    }

    #[test]
    fn what_is_kept_can_be_filled_in_as_it_is_asked_for() {
        let dir = std::env::temp_dir().join(format!("fly-island-folder-memo-fill-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let memo: FolderMemo<Vec<u32>> = FolderMemo::new();
        memo.with(&dir, |_| Vec::new(), |seen| seen.push(1));
        assert_eq!(memo.with(&dir, |_| Vec::new(), |seen| seen.clone()), vec![1]);
        fs::remove_dir_all(&dir).unwrap();
    }
}
