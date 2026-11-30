const { chromium, webkit } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const css = [...fs.readFileSync('app/globals.css','utf8').matchAll(/^@import "\.\.\/([^"]+)"/gm)].map(m => fs.readFileSync(m[1],'utf8')).join('\n');
const profiles = [320,360,390,412,768,892,1440];
(async () => {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    for (const width of profiles) {
      const page = await browser.newPage({viewport:{width,height:width===892?412:900}});
      for (const access of ['guest','staff','manager']) {
        const extra = access==='guest'?'': '<a class="tab sidebar-staff-tab" href="#staff"><span class="sidebar-tab-label">Staff</span></a>';
        const hr = access==='manager'?'<a class="tab sidebar-staff-tab sidebar-hr-tab" href="#hr"><span class="sidebar-tab-label">Employee Access</span></a>':'';
        await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>* {box-sizing: border-box} body{margin:0} ${css}</style><div class="app player-workspace navigation-collapsed"><aside class="console-sidebar console-sidebar-collapsed booking-focused-sidebar"><button class="console-sidebar-toggle">nav</button><div><div class="app-title-row"><a class="brand-logo" href="#home">VRena</a><div class="language-picker"><button>EN</button></div></div><h1 class="sr-only">Booking</h1><p class="muted">Booking</p></div><a class="profile-chip" href="#account"><div class="avatar">🎭</div><div>Account</div></a><div class="tabs booking-focused-tabs"><a class="tab sidebar-book-tab" href="#book"><span class="sidebar-tab-label">Book now</span><span class="sidebar-mobile-book-label">Book</span></a><a class="tab sidebar-account-tab" href="#account">My account</a>${extra}${hr}</div><div class="shop-contact">Contact</div></aside><main><div style="height:2000px">Calendar</div></main></div>`);
        const g = await page.evaluate(() => {
          const sidebar = document.querySelector('aside');
          const b = sidebar.getBoundingClientRect();
          const c = [...sidebar.querySelectorAll('.sidebar-book-tab, .sidebar-staff-tab, .profile-chip, .language-picker > button')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
          return { height: b.height, top: Math.min(...c.map(e=>e.top))-b.top, bottom:b.bottom-Math.max(...c.map(e=>e.bottom)), target:Math.min(...c.map(e=>e.height)), overflow:document.documentElement.scrollWidth>innerWidth, position:getComputedStyle(sidebar).position };
        });
        if (width <= 960) {
          assert.equal(g.height, 53, JSON.stringify({width,access,g}));
          assert.equal(g.top, 4, JSON.stringify({width,access,g}));
          assert.ok(g.bottom >= 0 && g.bottom <= 6, JSON.stringify({width,access,g}));
          assert.ok(g.target >=44 && !g.overflow && g.position==='sticky', JSON.stringify({width,access,g}));
        } else assert.equal(g.height,900);
      }
      await page.close();
    }
    console.log(engine.name()+': 21 layout checks passed');
    await browser.close();
  }
})().catch(e=>{console.error(e); process.exit(1);});
