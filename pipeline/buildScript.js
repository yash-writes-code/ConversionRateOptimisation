export function buildInjectionScript({ validatedZones, styleProfile, banner, uiElement }) {
  const zonesJson = JSON.stringify(
    validatedZones.map((zone) => ({
      zone: zone.zone,
      sel: zone.selector,
      text: zone.new_text
    })),
    null,
    2
  );
  const styleJson = JSON.stringify(styleProfile || {}, null, 2);
  const bannerJson = JSON.stringify(banner || null, null, 2);
  const uiJson = JSON.stringify(uiElement || null, null, 2);

  return `
(function() {
  'use strict';

  var zones = ${zonesJson};
  var styleProfile = ${styleJson};
  var banner = ${bannerJson};
  var uiElement = ${uiJson};

  function setStyles(node, styles) {
    Object.keys(styles).forEach(function(key) {
      node.style[key] = styles[key];
    });
  }

  function createBanner() {
    if (!banner || !banner.text) return;

    var existing = document.getElementById('troopod-offer-banner');
    if (existing) existing.remove();

    var bannerNode = document.createElement('div');
    bannerNode.id = 'troopod-offer-banner';
    bannerNode.setAttribute('data-troopod-ui', 'banner');
    bannerNode.innerText = banner.text;
    setStyles(bannerNode, {
      position: 'fixed',
      top: '0',
      left: '0',
      right: '0',
      zIndex: '2147483646',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '54px',
      padding: '14px 24px',
      background: banner.backgroundColor || styleProfile.accentColor || '#111827',
      color: banner.textColor || styleProfile.accentTextColor || '#ffffff',
      fontFamily: styleProfile.fontFamily || 'inherit',
      fontWeight: '700',
      letterSpacing: '0.01em',
      boxShadow: styleProfile.shadow || '0 12px 28px rgba(15, 23, 42, 0.18)'
    });

    document.body.prepend(bannerNode);
    document.body.style.paddingTop = bannerNode.offsetHeight + 'px';
  }

  function createOptionalUiElement() {
    if (!uiElement || !uiElement.should_add || !uiElement.text) return;

    var anchorZone = zones.find(function(zone) {
      return zone.zone === uiElement.anchor_zone || zone.name === uiElement.anchor_zone;
    });

    var anchorSelector = anchorZone ? anchorZone.sel : null;
    if (!anchorSelector) return;

    var anchor = document.querySelector(anchorSelector);
    if (!anchor || !anchor.parentElement) return;

    var existing = document.getElementById('troopod-optional-ui');
    if (existing) existing.remove();

    var node = document.createElement('div');
    node.id = 'troopod-optional-ui';
    node.setAttribute('data-troopod-ui', uiElement.type);
    node.innerText = uiElement.text;

    var commonStyles = {
      fontFamily: styleProfile.fontFamily || 'inherit',
      color: styleProfile.textColor || '#111827'
    };

    if (uiElement.type === 'promo_pill') {
      setStyles(node, Object.assign({}, commonStyles, {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        marginTop: '14px',
        padding: '10px 16px',
        borderRadius: styleProfile.borderRadius || '999px',
        background: styleProfile.accentSoftColor || 'rgba(17, 24, 39, 0.08)',
        border: '1px solid ' + (styleProfile.accentBorderColor || 'rgba(17, 24, 39, 0.12)'),
        color: styleProfile.accentColor || styleProfile.textColor || '#111827',
        fontSize: '14px',
        fontWeight: '700',
        width: 'fit-content'
      }));
    } else if (uiElement.type === 'support_card') {
      setStyles(node, Object.assign({}, commonStyles, {
        display: 'block',
        marginTop: '16px',
        padding: '16px 18px',
        borderRadius: styleProfile.cardRadius || styleProfile.borderRadius || '18px',
        background: styleProfile.surfaceColor || '#ffffff',
        border: '1px solid ' + (styleProfile.accentBorderColor || 'rgba(17, 24, 39, 0.1)'),
        boxShadow: styleProfile.softShadow || '0 12px 24px rgba(15, 23, 42, 0.08)',
        fontSize: '15px',
        lineHeight: '1.5',
        maxWidth: '420px'
      }));
    } else {
      return;
    }

    anchor.insertAdjacentElement('afterend', node);
  }

  zones.forEach(function(z) {
    try {
      var el = document.querySelector(z.sel);
      if (!el) return;
      el.innerText = z.text;
    } catch (e) {
      console.warn('[troopod] zone update failed:', z.sel, e.message);
    }
  });

  createBanner();
  createOptionalUiElement();
})();
  `.trim();
}
