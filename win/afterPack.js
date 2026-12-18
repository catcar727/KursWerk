// Setzt Symbol und Versionsinfos in KursWerk.exe ohne Wine (reines JavaScript)
const ResEdit = require("resedit"), fs = require("fs"), path = require("path");
exports.default = async ctx => {
  if (ctx.electronPlatformName !== "win32") return;
  const exe = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`);
  const v = ctx.packager.appInfo.version.split(".").map(Number);
  const pe = ResEdit.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, "build", "icon.ico")));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  vi.setFileVersion(v[0], v[1], v[2] || 0, 0, 1033); vi.setProductVersion(v[0], v[1], v[2] || 0, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: "KursWerk", ProductName: "KursWerk", CompanyName: "Christian Hitzler", OriginalFilename: "KursWerk.exe", InternalName: "KursWerk", LegalCopyright: "© 2026 Christian Hitzler" });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
};
