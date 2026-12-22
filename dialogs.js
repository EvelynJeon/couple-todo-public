import {app} from './runtime.js';
import {el,dateFormat,isRepeating} from './shared.js';

const repeatDeleteDialog = el('repeatDeleteDialog');
const repeatDeleteForm = el('repeatDeleteForm');
let repeatDeleteRequest;
el('cancelRepeatDelete').onclick = () => repeatDeleteDialog.close();
repeatDeleteDialog.addEventListener('cancel', event => {
  if (repeatDeleteForm.querySelector('button').disabled) event.preventDefault();
});
repeatDeleteForm.onsubmit = async event => {
  event.preventDefault();
  const scope = event.submitter?.value;
  if (!['single', 'following', 'all'].includes(scope) || !repeatDeleteRequest) return;
  const {item, after, occurrence} = repeatDeleteRequest;
  const controls = repeatDeleteForm.querySelectorAll('button');
  if (controls[0].disabled) return;
  for (const control of controls) control.disabled = true;
  const status = el('repeatDeleteStatus');
  status.textContent = 'Deleting…';
  status.hidden = false;
  try {
    const changed = await app.sync(scope === 'all'
      ? {op:'delete', id:item.id}
      : {op:'delete_occurrence', id:item.id, occurrence, scope});
    if (changed) {
      repeatDeleteDialog.close();
      if (after) after();
    } else {
      status.textContent = 'Could not delete. Please try again.';
    }
  } finally {
    for (const control of controls) control.disabled = false;
  }
};
function remove(item, after, occurrence) {
  if (occurrence && (isRepeating(item) || (item.kind === 'event' && !item.due_date))) {
    repeatDeleteRequest = {item, after, occurrence};
    const type = item.kind === 'task' ? 'task' : item.due_date ? 'event' : 'activity';
    el('repeatDeleteTitle').textContent = 'Delete repeating ' + type;
    const [year, month, day] = occurrence.split('-').map(Number);
    el('repeatDeleteDate').textContent = dateFormat.format(new Date(year, month - 1, day));
    el('repeatDeleteStatus').hidden = true;
    repeatDeleteDialog.showModal();
    return;
  }
  confirmDelete(() => app.sync({op:'delete', id:item.id}, after));
}
function confirmDelete(onConfirm, message = 'Delete this item?') {
  const dialog = el('deleteDialog');
  el('deleteTitle').textContent = message;
  dialog.returnValue = '';
  dialog.onclose = () => {
    if (dialog.returnValue === 'delete') onConfirm();
  };
  dialog.showModal();
}

export {confirmDelete,remove,repeatDeleteDialog};
