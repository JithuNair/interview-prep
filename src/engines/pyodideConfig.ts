export const PYODIDE_VERSION = '314.0.8';
export const PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
/** Packages loaded when the engine first starts. Others load when an item or your code needs them. */
export const BASE_PACKAGES = ['numpy', 'pandas'];
export const KNOWN_PACKAGES = ['numpy', 'pandas', 'scipy', 'scikit-learn', 'statsmodels'];
export const PY_TIMEOUT_MS = 10_000;
