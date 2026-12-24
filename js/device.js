// Standalone headsets get a leaner ocean from the start, so entering VR never recompiles shaders.
// ?lite=1 or ?lite=0 forces the choice, which lets the headset path be checked on a desktop.
const force = new URLSearchParams(location.search).get('lite');
export const LITE = force !== null ? force !== '0' : /OculusBrowser|Quest|Pico/i.test(navigator.userAgent);
export const defines = LITE ? { LITE: 1 } : {};
