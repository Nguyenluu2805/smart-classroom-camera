'use client';

import { useCallback, useRef, useState } from 'react';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export function useCamera() {
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isActive, setIsActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [devices, setDevices] = useState<CameraDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopTracksOnly = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopTracksOnly();
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
  }, [stopTracksOnly]);

  const enumerateVideoDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return [];
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setDevices(videoInputs);
      return videoInputs;
    } catch {
      return [];
    }
  }, []);

  const startCamera = useCallback(
    async (opts?: { facingMode?: 'user' | 'environment'; deviceId?: string }) => {
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        const msg =
          'Trình duyệt không hỗ trợ truy cập camera. Vui lòng dùng Chrome trên máy tính/điện thoại qua HTTPS hoặc localhost.';
        setCameraError(msg);
        throw new Error(msg);
      }

      const targetFacing = opts?.facingMode ?? facingMode;
      const targetDeviceId = opts?.deviceId;

      // Release previous stream before opening new one (important on mobile phones)
      stopTracksOnly();

      const videoConstraints: MediaTrackConstraints = targetDeviceId
        ? {
            deviceId: { exact: targetDeviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false, // Never record audio
        });

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        const settings = videoTrack?.getSettings?.() ?? {};

        if (settings.deviceId) setActiveDeviceId(settings.deviceId);
        if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
          setFacingMode(settings.facingMode);
        } else {
          setFacingMode(targetFacing);
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.muted = true;
          videoRef.current.playsInline = true;
          await videoRef.current.play().catch(() => {
            // Autoplay fallback handled by muted + playsInline
          });
        }

        setIsActive(true);
        await enumerateVideoDevices();
        return stream;
      } catch (err) {
        let msg = 'Không thể bật camera. Vui lòng kiểm tra quyền truy cập camera của trình duyệt.';
        if (err instanceof DOMException) {
          if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
            msg = 'Bạn đã từ chối quyền truy cập camera. Hãy cấp quyền camera trong cài đặt trình duyệt.';
          } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
            msg = 'Không tìm thấy thiết bị camera nào trên máy này.';
          } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
            msg = 'Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó và thử lại.';
          } else if (err.name === 'OverconstrainedError') {
            msg = 'Camera không đáp ứng chế độ đã chọn. Đang thử chế độ mặc định.';
          }
        }
        setCameraError(msg);
        setIsActive(false);
        throw new Error(msg);
      }
    },
    [facingMode, stopTracksOnly, enumerateVideoDevices]
  );

  const switchFacingMode = useCallback(async () => {
    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    await startCamera({ facingMode: nextFacing });
    return nextFacing;
  }, [facingMode, startCamera]);

  return {
    videoRef,
    isActive,
    facingMode,
    devices,
    activeDeviceId,
    cameraError,
    setCameraError,
    startCamera,
    stopCamera,
    switchFacingMode,
    enumerateVideoDevices,
  };
}
