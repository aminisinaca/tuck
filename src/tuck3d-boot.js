// Swap the flat portrait for the 3D one, if this browser can draw it.
const stage = document.getElementById('stage');
if (stage && window.Tuck3D) {
  try {
    window.Tuck3D.mountTuck(stage);
    stage.querySelector('img')?.remove();
  } catch { /* keep the flat portrait */ }
}
