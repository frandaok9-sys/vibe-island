//! The built-in panel's brightness through WMI (`ROOT\WMI`): its level now and an event for each
//! change, whatever made it (the Fn keys, the quick settings slider, the power plan). Desktop
//! monitors are not in WMI and read as unavailable.
//!
//! Callers must run on a thread in the multithreaded COM apartment (see [`super::com`]).
//! `CoInitializeSecurity` is deliberately not called: it is process-wide and WebView2 runs in this
//! process. The proxy blanket on the one services object is enough for these local queries, and
//! the semisynchronous enumerators need no callback sink.

use std::time::Duration;

use windows::{
    core::{w, BSTR, HRESULT},
    Win32::System::{
        Com::{
            CoCreateInstance, CoSetProxyBlanket, CLSCTX_INPROC_SERVER, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
        },
        Variant::{VariantClear, VariantToInt32, VARIANT},
        Wmi::{
            IEnumWbemClassObject, IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY,
            WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_S_TIMEDOUT,
        },
    },
};

/// RPC_C_AUTHN_WINNT and RPC_C_AUTHZ_NONE (rpcdce.h), spelled out to spare the crate the whole
/// Rpc feature for two numbers.
const RPC_C_AUTHN_WINNT: u32 = 10;
const RPC_C_AUTHZ_NONE: u32 = 0;

pub(crate) struct Brightness(IWbemServices);

impl Brightness {
    pub(crate) fn connect() -> windows::core::Result<Self> {
        // SAFETY: WbemLocator is a valid in-process class id with no outer object; the returned
        // interfaces are reference counted by their wrappers. Empty BSTRs mean "current user,
        // default locale" and no context is passed.
        unsafe {
            let locator: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER)?;
            let empty = BSTR::new();
            let services = locator.ConnectServer(&BSTR::from(r"ROOT\WMI"), &empty, &empty, &empty, 0, &empty, None)?;
            CoSetProxyBlanket(
                &services,
                RPC_C_AUTHN_WINNT,
                RPC_C_AUTHZ_NONE,
                None,
                RPC_C_AUTHN_LEVEL_CALL,
                RPC_C_IMP_LEVEL_IMPERSONATE,
                None,
                EOAC_NONE,
            )?;
            Ok(Self(services))
        }
    }

    /// The active panel's brightness in percent, `None` without a panel WMI controls.
    pub(crate) fn current(&self) -> windows::core::Result<Option<u8>> {
        let query = BSTR::from("SELECT CurrentBrightness FROM WmiMonitorBrightness WHERE Active = TRUE");
        // SAFETY: `self.0` is a live services proxy; the BSTRs outlive the call and no context is passed.
        let rows = unsafe {
            self.0.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None)?
        };
        Ok(next_object(&rows, Duration::from_secs(5))?.and_then(|row| percent(&row, w!("CurrentBrightness"))))
    }

    /// Every later change, in order, until the enumerator is dropped.
    pub(crate) fn changes(&self) -> windows::core::Result<BrightnessChanges> {
        let query = BSTR::from("SELECT Brightness FROM WmiMonitorBrightnessEvent");
        // SAFETY: as in `current`.
        let events = unsafe {
            self.0.ExecNotificationQuery(
                &BSTR::from("WQL"),
                &query,
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None,
            )?
        };
        Ok(BrightnessChanges(events))
    }
}

pub(crate) struct BrightnessChanges(IEnumWbemClassObject);

impl BrightnessChanges {
    /// The next change in percent, or `Ok(None)` when none came within `timeout`. An error means
    /// the subscription is gone (WMI restarted) and must be made again.
    pub(crate) fn next(&self, timeout: Duration) -> windows::core::Result<Option<u8>> {
        Ok(next_object(&self.0, timeout)?.and_then(|event| percent(&event, w!("Brightness"))))
    }
}

fn next_object(rows: &IEnumWbemClassObject, timeout: Duration) -> windows::core::Result<Option<IWbemClassObject>> {
    let mut objects = [None];
    let mut returned = 0u32;
    let milliseconds = i32::try_from(timeout.as_millis()).unwrap_or(i32::MAX);
    // SAFETY: `rows` is a live enumerator, `objects` has room for the one object asked for and
    // `returned` is a valid output.
    let result = unsafe { rows.Next(milliseconds, &mut objects, &mut returned) };
    if result == HRESULT(WBEM_S_TIMEDOUT.0) || (result.is_ok() && returned == 0) {
        return Ok(None);
    }
    result.ok()?;
    Ok(objects[0].take())
}

fn percent(object: &IWbemClassObject, property: windows::core::PCWSTR) -> Option<u8> {
    let mut value = VARIANT::default();
    // SAFETY: `object` is live, `property` is a static NUL-terminated name and `value` is a valid
    // VARIANT that Get fills; it is cleared below whatever the conversion gives.
    let read = unsafe { object.Get(property, 0, &mut value, None, None).and_then(|()| VariantToInt32(&value)) };
    // SAFETY: `value` was initialized by VARIANT::default or by Get; clearing it once frees any data.
    let _ = unsafe { VariantClear(&mut value) };
    read.ok().and_then(|level| u8::try_from(level.clamp(0, 100)).ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "requires a laptop panel whose brightness WMI controls"]
    fn reads_the_panel_brightness_and_subscribes_to_changes() {
        let _apartment = crate::win32::com::ComApartment::multithreaded().unwrap();
        let brightness = Brightness::connect().unwrap();
        let level = brightness.current().unwrap();
        println!("brightness: {level:?}");
        assert!(level.is_some_and(|level| level <= 100));
        let changes = brightness.changes().unwrap();
        // Nobody touches the brightness in the test: the wait times out quietly.
        assert_eq!(changes.next(Duration::from_millis(300)).unwrap(), None);
    }
}
