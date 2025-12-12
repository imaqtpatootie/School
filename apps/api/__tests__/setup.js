// Global test setup
import { TextEncoder, TextDecoder } from 'util';

// Add TextEncoder and TextDecoder to global for tests
// This is needed because they are not available in Node's global scope by default
// but are used by some dependencies
if (typeof global.TextEncoder === 'undefined') {
  global.TextEncoder = TextEncoder;
}

if (typeof global.TextDecoder === 'undefined') {
  global.TextDecoder = TextDecoder;
}

// Add any other global test setup here
