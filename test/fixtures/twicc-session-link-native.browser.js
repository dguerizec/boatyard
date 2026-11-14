document.body.innerHTML = '<div draggable="true" style="position:absolute;left:30px;top:30px;width:220px;height:180px;background:teal">Source session</div>';
document.querySelector('div').addEventListener('dragstart', event => {
  event.dataTransfer.effectAllowed = 'copyMove';
  event.dataTransfer.setData('application/x-boatyard-session-link', JSON.stringify({
    id: 'source', title: 'Source', url: `${window.sourceOrigin}/project/p/session/source`
  }));
});
const result = await window.nativeKanbanTest.drag({});
if (result.drops !== 1 || result.text !== 'Existing draft [Source](/project/p/session/source)') {
  throw new Error(`Native cross-view session insertion failed: ${JSON.stringify(result)}`);
}
window.browserTestResult = 'passed';
