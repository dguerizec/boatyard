const { ipcMain, WebContentsView } = require('electron');
const { execFileSync } = require('node:child_process');
const { createServer } = require('node:http');
const { createTwiccSessionLinkScript } = require('../../build/main/twiccSessionLink');

module.exports = async win => {
  const server = createServer((_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end(`<!doctype html><section data-session-link-drop="target"><div class="message-input"><wa-textarea></wa-textarea></div></section>
      <script>
      const field = document.querySelector('wa-textarea');
      field.attachShadow({mode:'open'}).innerHTML = '<textarea>Existing draft </textarea>';
      const input = field.shadowRoot.querySelector('textarea');
      input.setSelectionRange(input.value.length, input.value.length);
      window.drops = 0;
      document.querySelector('section').style.cssText = 'height:500px;background:#ddd';
      document.querySelector('section').addEventListener('drop', event => {
        window.drops++;
        input.setRangeText(event.dataTransfer.getData('text/plain'), input.selectionStart, input.selectionEnd, 'end');
      });
      </script>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  win.on('closed', () => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true } });
  win.contentView.addChildView(view);
  win.setBounds({ x: 0, y: 0, width: 900, height: 650 });
  view.setBounds({ x: 450, y: 0, width: 450, height: 600 });
  view.webContents.on("console-message", event => { if (event.level === "error") console.error(event.message); });
  await view.webContents.loadURL(`${origin}/project/p/session/target`);
  await view.webContents.executeJavaScript(createTwiccSessionLinkScript());
  win.show(); win.focus();
  ipcMain.handle('kanban-test:drag', async () => {
    await win.webContents.executeJavaScript(`window.sourceOrigin = ${JSON.stringify(origin)}`);
    const id = String(win.getNativeWindowHandle().readUInt32LE(0));
    const bounds = win.getBounds(), content = win.getContentBounds();
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const move = (x, y) => execFileSync('xdotool', ['mousemove', '--window', id,
      String(x + content.x - bounds.x), String(y + content.y - bounds.y)]);
    move(100, 100); await pause(80);
    execFileSync('xdotool', ['mousedown', '1']);
    try {
      for (let x = 110; x <= 650; x += 30) { move(x, 100); await pause(40); }
      await pause(150);
    } finally { execFileSync('xdotool', ['mouseup', '1']); }
    await pause(100);
    return view.webContents.executeJavaScript(`({ drops: window.drops, text: document.querySelector('wa-textarea').shadowRoot.querySelector('textarea').value })`);
  });
};
