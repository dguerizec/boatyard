const assert = require('node:assert/strict');
const { join } = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');
const handlers = new Map();
const handle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, listener) => { handlers.set(channel, listener); handle(channel, listener); };
require(join(process.cwd(), 'build/main/main.js'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const timeout = setTimeout(() => { console.error('Native GitHub import timed out'); app.exit(1); }, 45000);
app.whenReady().then(async () => {
  while (!BrowserWindow.getAllWindows().length || !handlers.has('projects:clone-github-import')) await delay(25);
  const win = BrowserWindow.getAllWindows()[0];
  const evaluate = source => win.webContents.executeJavaScript(source);
  const waitFor = async predicate => {
    for (let index = 0; index < 200; index++) {
      if (await evaluate(predicate)) return;
      await delay(25);
    }
    throw new Error('Native import state did not arrive: ' + predicate + '\n' + await evaluate(`document.querySelector('.github-import')?.textContent || document.querySelector('.form-error')?.textContent || ''`));
  };
  await waitFor('!!document.querySelector("#add-project") && !!document.querySelector(".project-nav-row")');
  await evaluate(`document.querySelector('#add-project').click(); [...document.querySelectorAll('button')].find(button => button.textContent === 'From GitHub').click();`);
  await evaluate(`document.querySelector('.github-import input').value = 'https://github.com/team/project'; [...document.querySelectorAll('button')].find(button => button.textContent === 'Analyze repository').click();`);
  await waitFor(`!![...document.querySelectorAll('button')].find(button => button.textContent === 'Clone repository' && !button.disabled)`);
  const expected = join(process.env.BOATYARD_IMPORT_PROJECTS, 'custom/initiated/project');
  assert.equal(await evaluate(`document.querySelectorAll('.github-import input')[1].value`), expected);
  await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent === 'Clone repository').click()`);
  await waitFor(`!!document.querySelector('.project-form [name=sourcePath]')`);
  assert.equal(await evaluate(`document.querySelector('[name=sourcePath]').value`), expected);
  await evaluate(`document.querySelector('.project-form').requestSubmit()`);
  await waitFor(`!!document.querySelector('.workspace-layout-dialog[open] .workspace-layout-list-item')`);
  await evaluate(`(() => {
    const dialog = document.querySelector('.workspace-layout-dialog[open]');
    [...dialog.querySelectorAll('.workspace-layout-list-item')].find(item => item.textContent.includes('Blank')).click();
    [...dialog.querySelectorAll('button')].find(button => button.textContent === 'Use this layout').click();
  })()`);
  await waitFor(`!!document.querySelector('.workspace-layout-toast')`);
  const state = await handlers.get('state:get')({ sender: win.webContents });
  assert.equal(state.projects.length, 2);
  const imported = state.projects.find(project => project.sourcePath === expected);
  assert.ok(imported);
  assert.equal(imported.gitUrl, 'https://github.com/team/project.git');
  assert.equal(state.navigation.projectId, imported.id);
  console.log('GITHUB_IMPORT_NATIVE_PASSED'); clearTimeout(timeout); app.exit(0);
}).catch(error => { console.error(error); clearTimeout(timeout); app.exit(1); });
