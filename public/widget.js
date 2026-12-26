/* Beyond88 Webring widget - add one script tag to join the navigation. */
(function () {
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
    var widget = document.createElement('div');
    widget.setAttribute('data-beyond88-widget', 'true');
    widget.style.cssText = 'display:inline-flex;flex-direction:column;align-items:center;gap:4px;background:transparent;border:0;box-shadow:none;outline:0;padding:0;';
    var car = document.createElement('img');
    var graphics = {
      delorean: ['https://webring.beyond88.net/api/widget-assets/widget-car', 'Beyond88 time-travelling DeLorean', '220px'],
      b88: ['https://webring.beyond88.net/api/widget-assets/badge', 'Beyond 88 shield', '92px'],
      beyond88: ['https://webring.beyond88.net/api/widget-assets/title', 'Beyond 88 Webring logo', '250px']
    };
    var graphic = graphics[requestedStyle] || graphics.delorean;
    car.src = graphic[0];
    car.alt = graphic[1];
    car.style.cssText = 'display:block;width:' + graphic[2] + ';max-width:100%;height:auto;object-fit:contain;';
    var brandLink = document.createElement('a');
    brandLink.href = 'https://webring.beyond88.net/';
    brandLink.setAttribute('aria-label', 'Visit the Beyond 88 Webring');
    brandLink.title = 'Visit the Beyond 88 Webring';
    brandLink.style.cssText = 'display:block;background:transparent;border:0;box-shadow:none;outline:0;';
    brandLink.appendChild(car);
    var box = document.createElement('nav');
    box.setAttribute('aria-label', 'Beyond88 Webring');
    box.innerHTML = '<span aria-hidden="true">[</span> <a class="beyond88-previous" href="' + previous.url + '">Previous</a> <span aria-hidden="true">|</span> <a class="beyond88-random" href="' + random.url + '">Random</a> <span aria-hidden="true">|</span> <a class="beyond88-next" href="' + next.url + '">Next</a> <span aria-hidden="true">]</span>';
    box.style.cssText = 'font: bold 14px/1.4 Courier New,monospace;background:transparent;color:#f4efda;border:0;box-shadow:none;outline:0;padding:0;display:inline-flex;gap:7px;align-items:center;';
    box.querySelectorAll('a').forEach(function (link) {
      link.style.cssText = 'color:#c6ed91;background:transparent;border:0;box-shadow:none;outline:0;';
    });
    widget.appendChild(brandLink);
    widget.appendChild(box);
    scriptElement && scriptElement.insertAdjacentElement('afterend', widget);
  }

  fetch(endpoint).then(function (response) { return response.json(); }).then(function (data) { render(data.websites); }).catch(function () {});
}());
