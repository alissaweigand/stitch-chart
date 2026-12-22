// "Name your project": asked once, over the new board. Only the home screen calls this, never opening a saved pattern.
function askProjectName(p){
  const d = $('nameDlg'), input = $('nameInput');
  input.value = p.name; d.returnValue = ''; d.showModal(); input.select();
  d.onclose = () => {
    const name = input.value.trim();
    // Cancel and Esc keep the default name; the project stays either way
    if(d.returnValue !== 'ok' || !name || cur !== p) return;
    $('patName').value = name; $('patName').onchange();
  };
}
// Cancel is not a submit button, so Enter in the field means Create
$('nameCancel').onclick = () => $('nameDlg').close('cancel');
