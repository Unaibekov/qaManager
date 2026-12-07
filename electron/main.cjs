const { app, BrowserWindow, net, protocol, session } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const scheme = "bughunters";
protocol.registerSchemesAsPrivileged([
  {
    scheme,
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);

app.setName("Bug Hunters");
app.setPath("userData", path.join(app.getPath("appData"), "BugHunters"));
const development = process.argv.includes("--dev") && !app.isPackaged;
let devServer;

async function start() {
  let origin = `${scheme}://app`;
  if (development) {
    const { createServer } = await import("vite");
    devServer = await createServer({
      server: { host: "127.0.0.1", port: 43173, strictPort: true },
    });
    await devServer.listen();
    origin = `http://127.0.0.1:${devServer.httpServer.address().port}`;
  } else {
    const root = path.join(app.getAppPath(), "dist");
    protocol.handle(scheme, (request) => {
      const url = new URL(request.url);
      if (url.hostname !== "app")
        return new Response("Not found", { status: 404 });
      let filename;
      try {
        filename = path.resolve(
          root,
          url.pathname === "/"
            ? "index.html"
            : `.${decodeURIComponent(url.pathname)}`,
        );
      } catch {
        return new Response("Bad request", { status: 400 });
      }
      if (!filename.startsWith(root + path.sep))
        return new Response("Not found", { status: 404 });
      return net.fetch(pathToFileURL(filename).toString());
    });
  }
  session.defaultSession.setPermissionRequestHandler(
    (_webContents, _permission, callback) => callback(false),
  );
  const window = new BrowserWindow({
    title: "Bug Hunters — QA Regression Manager",
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    autoHideMenuBar: true,
    icon: path.join(app.getAppPath(), "dist", "images", "bug-hunters-logo.png"),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });
  window.setMenuBarVisibility(false);
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(`${origin}/`)) event.preventDefault();
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            webSecurity: true,
            javascript: false,
          },
        },
      };
    }
    return { action: "deny" };
  });
  await window.loadURL(`${origin}/`);
}

app
  .whenReady()
  .then(start)
  .catch((error) => {
    console.error(error);
    app.quit();
  });
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  if (devServer) void devServer.close();
});
