import "@testing-library/jest-dom";

// Polyfill ResizeObserver for Recharts responsive containers in jsdom tests
if (typeof global.ResizeObserver === "undefined") {
  global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
