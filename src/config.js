const baseUrl = import.meta.env.BASE_URL || "/";
const absoluteUrlPattern = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i;
const trimSlashes = (value) => value.replace(/^\/+|\/+$/g, "");
const basePathPrefix = baseUrl === "/" ? "" : `/${trimSlashes(baseUrl)}`;

const resolveApiBase = (value) => {
  if (!value) return basePathPrefix;
  if (absoluteUrlPattern.test(value)) return value.replace(/\/+$/g, "");
  const path = trimSlashes(value);
  return path ? `${basePathPrefix}/${path}` : basePathPrefix;
};

export const withBasePath = (path) => {
  if (!path || absoluteUrlPattern.test(path) || /^(data|blob):/.test(path)) return path;
  if (baseUrl === "/" || path.startsWith(baseUrl)) return path;
  return `${baseUrl}${path.replace(/^\//, "")}`;
};

const mode = (
  import.meta.env.VITE_DATA_MODE || import.meta.env.DATA_MODE || "cloud"
).toLowerCase();
export const dataMode = mode === "self-hosted" ? "api" : "local";

const apiBase = resolveApiBase(
  import.meta.env.VITE_API_BASE_URL || import.meta.env.API_BASE_URL || "",
);
export const apiUrl = (path) => `${apiBase}${path}`;

// Uploaded files live next to the API, which may be on another host.
export const mediaUrl = (path) =>
  path?.startsWith("/uploads/") && absoluteUrlPattern.test(apiBase)
    ? apiUrl(path)
    : withBasePath(path);

export const commitSha =
  typeof __APP_COMMIT_SHA__ === "string" && __APP_COMMIT_SHA__ !== "unknown"
    ? __APP_COMMIT_SHA__
    : "";
export const buildDate = __APP_BUILD_DATE__;
export const repoUrl = (
  typeof __APP_REPO_URL__ === "string" && __APP_REPO_URL__
    ? __APP_REPO_URL__
    : "https://github.com/fcsonline/family-map"
).replace(/\/+$/g, "");
