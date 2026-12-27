import pkg from "../package.json" with { type: "json" };

/** 如 2.0.0；用 latest 镜像时带上提交号：2.0.0 (main-62b3287) */
export function appVersion(build = process.env.APP_VERSION): string {
  if (!build || build === "dev" || build === pkg.version) return pkg.version;
  return `${pkg.version} (${build.replace(/^(main-[0-9a-f]{7})[0-9a-f]+$/, "$1")})`;
}
