import { useCallback, useEffect, useRef, useState } from 'react';
import { validPoint } from '../utils/routeGeometry';

export function useDeviceLocation() {
  const [location, setLocation] = useState({ position: null, loading: false, error: '' });
  const mounted = useRef(false);
  const requestId = useRef(0);
  const requestLocation = useCallback(() => {
    const id = ++requestId.current;
    if (!navigator.geolocation) {
      setLocation(previous => ({ ...previous, loading: false, error: 'เบราว์เซอร์นี้ไม่รองรับการระบุตำแหน่ง ยังแสดงพื้นที่ตัวอย่างหรือเส้นทางเดิม' }));
      return;
    }
    setLocation(previous => ({ ...previous, loading: true, error: '' }));
    navigator.geolocation.getCurrentPosition(result => {
      if (!mounted.current || id !== requestId.current) return;
      const position = { lat: result.coords.latitude, lng: result.coords.longitude, accuracy: result.coords.accuracy };
      setLocation(validPoint(position) ? { position, loading: false, error: '' } : { position: null, loading: false, error: 'ไม่ได้รับพิกัดตำแหน่งที่ถูกต้อง' });
    }, error => {
      if (!mounted.current || id !== requestId.current) return;
      const message = error.code === 1 ? 'ยังไม่ได้รับอนุญาตตำแหน่ง กรุณาอนุญาต Location ของเว็บไซต์แล้วลองอีกครั้ง' : error.code === 3 ? 'ค้นหาตำแหน่งไม่สำเร็จในเวลาที่กำหนด กรุณาลองอีกครั้ง' : 'ยังหาตำแหน่งอุปกรณ์ไม่ได้ กรุณาตรวจสอบการเปิด Location';
      setLocation(previous => ({ ...previous, loading: false, error: message }));
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }, []);
  useEffect(() => {
    mounted.current = true;
    requestLocation();
    return () => { mounted.current = false; };
  }, [requestLocation]);
  return { ...location, requestLocation };
}
