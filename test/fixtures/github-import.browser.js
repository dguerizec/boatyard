import { createImportDestinationRulesEditor } from '../../src/renderer/importDestinationRulesEditor.js';
import { createGitHubImportView } from '../../src/renderer/githubImportView.js';
import { createProjectPageViews } from '../../src/renderer/projectPageViews.js';
import { cleanupPaneLayout } from '../../src/renderer/paneCleanup.js';
import { createGlobalSettingsViews } from '../../src/renderer/globalSettingsViews.js';
import { getSettingsFormController } from '../../src/renderer/settingsFormController.js';
import '../../src/renderer/styles.css';

const check = (value, message) => { if (!value) throw new Error(message); };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const button = (root, text) => [...root.querySelectorAll('button')].find(node => node.textContent === text);
let changes = 0;
const editor = createImportDestinationRulesEditor([
  { directory: 'personal', criteria: ['initiated'], enabled: true },
  { directory: 'external', criteria: [], enabled: true }
]);
document.body.append(editor.element);
editor.element.addEventListener('boatyard:settings-state-changed', () => changes++);
button(editor.element, 'Move down').click();
check(editor.getRules()[0].directory === 'external', 'Reordering changes rule precedence');
button(editor.element, 'Add destination rule').click();
const last = editor.element.querySelectorAll('fieldset')[2];
const path = last.querySelector('input[type=text]');
path.value = 'custom/private'; path.dispatchEvent(new Event('input'));
last.querySelector('[data-criterion=private]').click();
last.querySelector('[data-criterion=public]').click();
check(editor.getRules()[2].criteria.join(',') === 'public', 'Incompatible criteria are mutually exclusive');
check(changes >= 5, 'All editor operations mark settings dirty');

let saved;
const settings = createGlobalSettingsViews({
  boatyard: {}, applyFormControl() {}, applyFormControls() {}, getInstalledWidgets: () => [],
  getPluginGlobalSettingsSections: () => [], getGlobalPluginConfig: () => ({}), readPluginSettingsFieldValue() {},
  showOverlayDialog: async () => false, renderGlobalSettingsPage() {}, updatePluginEnabled: async () => {}, updateGlobalPluginConfig: async () => {}
}).createGlobalProjectsSettingsForm({ settings: { projectsBasePath: '/workspace/projects', importDestinationRules: [] }, onSubmit: values => { saved = values; } });
document.body.append(settings);
button(settings, 'Add destination rule').click();
const directoryInput = settings.querySelector('.import-rule input[type=text]');
directoryInput.value = '../escape'; directoryInput.dispatchEvent(new Event('input'));
await getSettingsFormController(settings).save().then(() => { throw new Error('Traversal should fail'); }, () => {});
check(!saved && !settings.querySelector('.form-error').hidden, 'Invalid rules cannot be saved');
directoryInput.value = 'custom/path'; directoryInput.dispatchEvent(new Event('input'));
await getSettingsFormController(settings).save();
check(saved.importDestinationRules[0].directory === 'custom/path', 'Global settings persist user-defined destination paths');

const result = {
  repository: 'team/project', name: 'project', description: 'Example repository', defaultBranch: 'main', viewer: 'example',
  facts: { owned: false, initiated: null, contributed: true, noContribution: false, others: true, private: false, public: true, fork: false, notFork: true },
  warnings: ['Initial author unknown'], matchedRule: 1, suggestedPath: '/workspace/projects/custom/project'
};
let resolveAnalysis;
let resolveClone;
let progress;
let cancelled = [];
let subscriptions = 0;
let clones = [];
const bridge = {
  analyzeGitHubImport: () => new Promise(resolve => { resolveAnalysis = resolve; }),
  cloneGitHubImport: input => { clones.push(input); return new Promise(resolve => { resolveClone = resolve; }); },
  cancelGitHubImport: async id => { cancelled.push(id); },
  onGitHubImportProgress: callback => { progress = callback; subscriptions++; return () => subscriptions--; }
};
const view = createGitHubImportView(bridge, () => { throw new Error('Disposed view must not open a project'); });
document.body.append(view);
const repository = view.querySelector('input');
repository.value = 'team/project';
button(view, 'Analyze repository').click();
const stale = resolveAnalysis;
repository.value = 'team/other'; repository.dispatchEvent(new Event('input'));
stale(result); await tick();
check(button(view, 'Clone repository').disabled, 'Stale analysis cannot enable cloning');
button(view, 'Analyze repository').click(); resolveAnalysis(result); await tick();
check(view.textContent.includes('Initiated by me: Unknown'), 'Unknown facts stay visible');
check(view.textContent.includes('rule 2'), 'Rule priority is explained');
button(view, 'Clone repository').click();
check(clones[0].destination === result.suggestedPath, 'Clone uses the suggested destination');
progress({ requestId: 'wrong', message: 'wrong' });
check(!view.textContent.includes('wrong'), 'Progress is scoped by request');
progress({ requestId: clones[0].requestId, message: 'Receiving objects: 42%' });
check(view.textContent.includes('Receiving objects: 42%'), 'Progress is displayed');
button(view, 'Cancel clone').click(); await tick();
check(cancelled[0] === clones[0].requestId, 'Cancel targets the running clone');
cleanupPaneLayout(view); resolveClone('/workspace/projects/project'); await tick();
check(subscriptions === 0, 'Cleanup releases the progress subscription');

const dashboard = document.createElement('div'); document.body.append(dashboard);
let values;
const pages = createProjectPageViews({
  importBridge: bridge, dashboardGrid: dashboard,
  workspace: document.createElement('div'), workspaceTitle: document.createElement('h1'), workspaceKicker: document.createElement('p'), workspaceSummary: document.createElement('p'),
  hideWebApps() {}, resetVisibleWebAppHosts() {},
  createProjectFormView(options) { values = options.initialValues; const form = document.createElement('form'); form.textContent = 'Project details'; return form; }
});
pages.renderCreateProjectPage();
button(dashboard, 'From GitHub').click();
button(dashboard, 'Analyze repository').click(); resolveAnalysis(result); await tick();
button(dashboard, 'Clone repository').click(); resolveClone('/workspace/projects/custom/project'); await tick();
check(values.sourcePath === '/workspace/projects/custom/project' && values.name === 'project' && values.devBranch === 'main', 'Successful clone pre-fills the existing creation form');
check(dashboard.textContent.includes('clone is kept'), 'User is told that cancellation preserves their clone');
check(subscriptions === 0, 'Moving to project details disposes the import view');
// Confirm usable layout at a narrow viewport without page-wide horizontal overflow.
document.body.style.width = '360px';
check(editor.element.getBoundingClientRect().width <= 360, 'Rules editor fits a narrow viewport');
window.browserTestResult = 'passed';
