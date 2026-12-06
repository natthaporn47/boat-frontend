// The controller consumes samples, independently of a remote/joystick implementation.
export function createMockGPSProvider(points, { intervalMs = 800, now = () => new Date().toISOString() } = {}) {
  let timer = null;
  return {
    start(onSample, onComplete) {
      this.stop();
      let index = 0;
      timer = setInterval(() => {
        const point = points[index++];
        if (point) onSample({ lat: point.lat, lng: point.lng, sequence: index - 1, timestamp: now(), source: 'simulation', fix: true, accuracy_m: 1 });
        if (index >= points.length) { this.stop(); onComplete?.(); }
      }, intervalMs);
    },
    stop() { clearInterval(timer); timer = null; },
  };
}
