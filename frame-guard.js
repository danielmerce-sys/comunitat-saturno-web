// Evita que la web es carregui dins d'un altre lloc (clickjacking). GitHub Pages no deixa
// posar capçaleres, així que es fa aquí: si estem dins d'un marc, s'amaga tot i s'intenta sortir-ne.
(function () {
  if (window.top === window.self) return;
  document.documentElement.style.display = 'none';
  try { window.top.location = window.self.location; } catch (_) { /* bloquejat: queda amagat */ }
})();
