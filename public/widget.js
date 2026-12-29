/* Beyond88 Webring widget - add one script tag to join the navigation. */
(function () {
  'use strict';

  var endpoint = 'https://webring.beyond88.net/data/all.json';
  var scriptElement = document.currentScript;
  var requestedStyle = 'delorean';
  try { requestedStyle = new URL(scriptElement.src).searchParams.get('style') || requestedStyle; } catch (_) {}
  var current = window.location.origin.replace(/\/$/, '');
  if (scriptElement && scriptElement.getAttribute('data-beyond88-preview-origin')) {
    current = normalise(scriptElement.getAttribute('data-beyond88-preview-origin'));
  }

  function normalise(value) {
    try { return new URL(value).origin.replace(/\/$/, ''); } catch (_) { return String(value).replace(/\/$/, ''); }
  }

  function parseColour(value) {
    var match = String(value || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
    if (match) return { r: +match[1], g: +match[2], b: +match[3], a: match[4] === undefined ? 1 : +match[4] };
    var hex = String(value || '').trim().match(/^#([0-9a-f]{3,8})$/i);
    if (hex) {
      var h = hex[1];
      if (h.length === 3 || h.length === 4) h = h.split('').map(function (c) { return c + c; }).join('');
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length > 6 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    return null;
  }

  function blend(top, bottom) {
    var alpha = top.a === undefined ? 1 : top.a;
    return {
      r: top.r * alpha + bottom.r * (1 - alpha),
      g: top.g * alpha + bottom.g * (1 - alpha),
      b: top.b * alpha + bottom.b * (1 - alpha),
      a: 1
    };
  }

  function luminance(colour) {
    return [colour.r, colour.g, colour.b].map(function (part) {
      part /= 255;
      return part <= 0.03928 ? part / 12.92 : Math.pow((part + 0.055) / 1.055, 2.4);
    }).reduce(function (sum, part, index) {
      return sum + part * [0.2126, 0.7152, 0.0722][index];
    }, 0);
  }

  function effectiveBackground(start) {
    var colour = { r: 255, g: 255, b: 255, a: 1 };
    var node = start || document.body;
    var backgrounds = [];
    while (node && node.nodeType === 1) {
      var style = window.getComputedStyle(node);
      var candidate = parseColour(style.backgroundColor);
      if (candidate && candidate.a > 0) backgrounds.push(candidate);
      // Gradients and photographs cannot be sampled safely without changing the
      // host page. The nearest solid colour is a conservative contrast estimate.
      node = node.parentElement;
    }
    // Paint from the outside in. The previous implementation blended while
    // walking outwards, allowing html/body to overwrite an opaque nested panel.
    backgrounds.reverse().forEach(function (candidate) {
      colour = blend(candidate, colour);
    });
    return colour;
  }

  function setImportant(element, property, value) {
    element.style.setProperty(property, value, 'important');
  }

  function adapt(widget, image, box, brandLink) {
    var background = effectiveBackground(widget.parentElement);
    var parentStyle = window.getComputedStyle(widget.parentElement);
    var complexBackground = parentStyle.backgroundImage && parentStyle.backgroundImage !== 'none';
    var darkBackground = luminance(background) < 0.48;
    var panel = !darkBackground || complexBackground;
    setImportant(widget, 'background', panel ? '#030411' : 'transparent');
    setImportant(widget, 'border', panel ? '2px solid #a5a17a' : '0');
    setImportant(widget, 'box-shadow', panel ? 'inset 0 0 0 1px #29b6c0' : 'none');
    setImportant(widget, 'padding', panel ? '6px 8px 5px' : '0');
    setImportant(box, 'color', '#f4efda');
    setImportant(box, 'text-shadow', 'none');
    setImportant(image, 'filter', 'none');
    box.querySelectorAll('a').forEach(function (linkElement) {
      setImportant(linkElement, 'color', '#c6ed91');
      setImportant(linkElement, 'text-shadow', 'none');
    });
    box.querySelectorAll('[aria-hidden="true"]').forEach(function (mark) {
      setImportant(mark, 'color', '#f4efda');
    });
    setImportant(box, 'flex-wrap', panel ? 'wrap' : 'nowrap');
    setImportant(box, 'justify-content', panel ? 'center' : 'normal');
    if (scriptElement && scriptElement.hasAttribute('data-beyond88-audit')) {
      setImportant(box, 'flex-wrap', 'wrap');
      setImportant(box, 'justify-content', 'center');
    }
    setImportant(brandLink, 'text-decoration', 'none');
    widget.setAttribute('data-beyond88-background', panel ? 'panel' : 'dark');
  }

  function watchBackground(widget, image, box, brandLink) {
    var refresh = function () { adapt(widget, image, box, brandLink); };
    var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    if (media) {
      if (media.addEventListener) media.addEventListener('change', refresh);
      else if (media.addListener) media.addListener(refresh);
    }
    var observer = new MutationObserver(refresh);
    var roots = [document.documentElement, document.body];
    roots.forEach(function (root) {
      if (root) observer.observe(root, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme'] });
    });
    refresh();
  }

  function render(websites) {
    if (!websites || websites.length < 1) return;
    var index = websites.findIndex(function (site) { return normalise(site.url) === current; });
    if (index < 0) return;
    var previous = websites[(index - 1 + websites.length) % websites.length];
    var next = websites[(index + 1) % websites.length];
    var others = websites.filter(function (_, i) { return i !== index; });
    var random = others.length ? others[Math.floor(Math.random() * others.length)] : previous;
    if (requestedStyle === 'custom') {
      var links = { previous: previous.url, random: random.url, next: next.url };
      window.Beyond88Webring = links;
      window.dispatchEvent(new CustomEvent('beyond88:ready', { detail: links }));
      return;
    }
    if (scriptElement && scriptElement.dataset.beyond88Initialized === 'true') return;
    if (scriptElement) scriptElement.dataset.beyond88Initialized = 'true';

    var widget = document.createElement('div');
    widget.setAttribute('data-beyond88-widget', 'true');
    widget.setAttribute('data-beyond88-style', requestedStyle);
    widget.style.cssText = 'display:inline-flex;flex-direction:column;align-items:center;gap:4px;background:transparent;border:0;box-shadow:none;outline:0;padding:0;max-width:100%;';
    var graphics = {
      delorean: ['https://webring.beyond88.net/api/widget-assets/widget-car', 'Beyond88 time-travelling DeLorean', '220px'],
      b88: ['https://webring.beyond88.net/api/widget-assets/badge', 'Beyond 88 shield', '92px'],
      beyond88: ['https://webring.beyond88.net/api/widget-assets/title', 'Beyond 88 Webring logo', '250px']
    };
    var graphic = graphics[requestedStyle] || graphics.delorean;
    var auditMode = scriptElement && scriptElement.hasAttribute('data-beyond88-audit');
    if (auditMode) widget.setAttribute('data-beyond88-audit', 'true');
    var image = document.createElement('img');
    image.src = graphic[0];
    image.alt = graphic[1];
    image.style.cssText = 'display:block;width:' + graphic[2] + ';max-width:100%;height:auto;object-fit:contain;';
    var brandLink = document.createElement('a');
    brandLink.href = 'https://webring.beyond88.net/';
    brandLink.setAttribute('aria-label', 'Visit the Beyond 88 Webring');
    brandLink.title = 'Visit the Beyond 88 Webring';
    brandLink.style.cssText = 'display:block;background:transparent;border:0;box-shadow:none;outline:0;';
    brandLink.appendChild(image);
    var box = document.createElement('nav');
    box.setAttribute('aria-label', 'Beyond88 Webring');
    box.innerHTML = '<span aria-hidden="true">[</span> <a class="beyond88-previous" href="' + previous.url + '">Previous</a> <span aria-hidden="true">|</span> <a class="beyond88-random" href="' + random.url + '">Random</a> <span aria-hidden="true">|</span> <a class="beyond88-next" href="' + next.url + '">Next</a> <span aria-hidden="true">]</span>';
    box.style.cssText = 'font:bold 14px/1.4 Courier New,monospace;background:transparent;border:0;box-shadow:none;outline:0;padding:0;display:inline-flex;gap:7px;align-items:center;white-space:nowrap;max-width:100%;';
    box.querySelectorAll('a').forEach(function (linkElement) {
      linkElement.style.cssText = 'background:transparent;border:0;box-shadow:none;outline:0;';
    });
    [
      [widget, 'display', 'inline-flex'], [widget, 'flex-direction', 'column'],
      [widget, 'align-items', 'center'], [widget, 'gap', '4px'],
      [widget, 'background', 'transparent'], [widget, 'border', '0'],
      [widget, 'box-shadow', 'none'], [widget, 'outline', '0'],
      [widget, 'padding', '0'], [widget, 'max-width', '100%'],
      [image, 'display', 'block'], [image, 'width', graphic[2]],
      [image, 'max-width', '100%'], [image, 'height', 'auto'],
      [image, 'object-fit', 'contain'], [box, 'display', 'inline-flex'],
      [box, 'align-items', 'center'], [box, 'gap', '7px'],
      [box, 'white-space', 'nowrap'], [box, 'max-width', '100%']
    ].forEach(function (entry) { setImportant(entry[0], entry[1], entry[2]); });
    if (auditMode) {
      setImportant(widget, 'min-width', '0');
      setImportant(widget, 'width', '100%');
      setImportant(box, 'min-width', '0');
      setImportant(box, 'width', '100%');
      setImportant(box, 'white-space', 'normal');
      setImportant(box, 'flex-wrap', 'wrap');
      setImportant(box, 'justify-content', 'center');
    }
    box.querySelectorAll('a').forEach(function (linkElement) {
      setImportant(linkElement, 'background', 'transparent');
      setImportant(linkElement, 'border', '0');
      setImportant(linkElement, 'box-shadow', 'none');
      setImportant(linkElement, 'outline', '0');
    });
    widget.appendChild(brandLink);
    widget.appendChild(box);
    scriptElement && scriptElement.insertAdjacentElement('afterend', widget);
    watchBackground(widget, image, box, brandLink);
  }

  fetch(endpoint).then(function (response) { return response.json(); }).then(function (data) { render(data.websites); }).catch(function () {});
}());
