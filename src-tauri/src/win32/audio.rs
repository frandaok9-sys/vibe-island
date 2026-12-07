//! Default audio output endpoints: master volume and peak meter.
//!
//! Callers must run on a thread that has entered a COM apartment (see
//! [`super::com::ComApartment`]).

use std::sync::Arc;

use windows::{
    core::{implement, Error, Result, PWSTR},
    Win32::{
        Foundation::E_UNEXPECTED,
        Media::Audio::{
            eMultimedia, eRender, ERole,
            Endpoints::{
                IAudioEndpointVolume, IAudioEndpointVolumeCallback, IAudioEndpointVolumeCallback_Impl,
                IAudioMeterInformation,
            },
            IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator, AUDIO_VOLUME_NOTIFICATION_DATA,
        },
        System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_ALL},
    },
};

use super::signal::Signal;

/// Which default output device to open; Windows can assign a different device to
/// each role. Only the multimedia one is read: music plays there.
#[derive(Debug, Clone, Copy)]
pub(crate) enum OutputRole {
    Multimedia,
}

impl OutputRole {
    fn erole(self) -> ERole {
        match self {
            Self::Multimedia => eMultimedia,
        }
    }
}

pub(crate) struct AudioDevices(IMMDeviceEnumerator);

impl AudioDevices {
    pub(crate) fn open() -> Result<Self> {
        // SAFETY: MMDeviceEnumerator is a valid class id, there is no outer
        // object, and the returned interface is reference counted by the wrapper.
        unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }.map(Self)
    }

    /// Default render (output) device for `role`.
    pub(crate) fn default_output(&self, role: OutputRole) -> Result<AudioOutput> {
        // SAFETY: `self.0` is a live enumerator; both arguments are plain enums.
        unsafe { self.0.GetDefaultAudioEndpoint(eRender, role.erole()) }.map(AudioOutput)
    }
}

pub(crate) struct AudioOutput(IMMDevice);

impl AudioOutput {
    /// The opaque device ID identifies an endpoint even between enumeration calls.
    pub(crate) fn id(&self) -> Result<String> {
        // SAFETY: GetId returns an owned, NUL-terminated string from the COM task allocator.
        let id = EndpointId(unsafe { self.0.GetId()? });
        // SAFETY: the buffer is live and NUL-terminated for the conversion.
        unsafe { id.0.to_string() }.map_err(|_| Error::from(E_UNEXPECTED))
    }

    pub(crate) fn volume(&self) -> Result<OutputVolume> {
        // SAFETY: `self.0` is a live device; no activation parameters are passed
        // and the typed Activate returns an owned interface.
        unsafe { self.0.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) }.map(OutputVolume)
    }

    pub(crate) fn peak_meter(&self) -> Result<PeakMeter> {
        // SAFETY: as in `volume`.
        unsafe { self.0.Activate::<IAudioMeterInformation>(CLSCTX_ALL, None) }.map(PeakMeter)
    }
}

struct EndpointId(PWSTR);

impl Drop for EndpointId {
    fn drop(&mut self) {
        // SAFETY: GetId allocated this buffer with the COM task allocator; we free it once.
        unsafe { CoTaskMemFree(Some(self.0.as_ptr().cast())) };
    }
}

pub(crate) struct OutputVolume(IAudioEndpointVolume);

impl OutputVolume {
    /// Master volume as a scalar in 0.0..=1.0.
    pub(crate) fn level(&self) -> Result<f32> {
        // SAFETY: `self.0` is a live endpoint volume interface; the call takes no
        // pointers.
        unsafe { self.0.GetMasterVolumeLevelScalar() }
    }

    /// Whether the endpoint is muted (the speaker key or the flyout), whatever its level.
    pub(crate) fn muted(&self) -> Result<bool> {
        // SAFETY: `self.0` is a live endpoint volume interface; the call takes no pointers.
        unsafe { self.0.GetMute() }.map(|muted| muted.as_bool())
    }

    /// Sets the master volume scalar. Windows rejects values outside 0.0..=1.0.
    pub(crate) fn set_level(&self, level: f32) -> Result<()> {
        // SAFETY: `self.0` is a live endpoint volume interface; a null event
        // context GUID is documented as allowed.
        unsafe { self.0.SetMasterVolumeLevelScalar(level, std::ptr::null()) }
    }
}

impl OutputVolume {
    /// Sets `changed` at every change of this endpoint's level or mute, whoever made it, until
    /// the returned subscription is dropped.
    pub(crate) fn changes(&self, changed: Arc<Signal>) -> Result<VolumeChanges> {
        let callback: IAudioEndpointVolumeCallback = VolumeChanged(changed).into();
        // SAFETY: both are live interfaces; the endpoint takes its own reference to the callback.
        unsafe { self.0.RegisterControlChangeNotify(&callback) }?;
        Ok(VolumeChanges { volume: self.0.clone(), callback })
    }
}

/// The audio service calls this on one of its own threads; it must not block or call back in.
#[implement(IAudioEndpointVolumeCallback)]
struct VolumeChanged(Arc<Signal>);

#[allow(non_snake_case, reason = "the COM interface names the method")]
impl IAudioEndpointVolumeCallback_Impl for VolumeChanged_Impl {
    fn OnNotify(&self, _change: *mut AUDIO_VOLUME_NOTIFICATION_DATA) -> Result<()> {
        self.0.set();
        Ok(())
    }
}

/// A subscription made by [`OutputVolume::changes`].
pub(crate) struct VolumeChanges {
    volume: IAudioEndpointVolume,
    callback: IAudioEndpointVolumeCallback,
}

impl Drop for VolumeChanges {
    fn drop(&mut self) {
        // SAFETY: the same live endpoint and callback that were registered, unregistered once.
        let _ = unsafe { self.volume.UnregisterControlChangeNotify(&self.callback) };
    }
}

pub(crate) struct PeakMeter(IAudioMeterInformation);

impl PeakMeter {
    /// Current output peak in 0.0..=1.0.
    pub(crate) fn peak(&self) -> Result<f32> {
        // SAFETY: `self.0` is a live meter interface; the call takes no pointers.
        unsafe { self.0.GetPeakValue() }
    }
}
