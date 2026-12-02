/* eslint-disable @typescript-eslint/no-require-imports */

async function openMenu(page) { const menu = page.getByRole('button', { name: 'Mở menu', exact: true }); if (await menu.isVisible() && !await page.getByRole('navigation').isVisible()) await menu.click(); }
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
 const b = await chromium.launch({channel:'msedge',headless:true});
 try {for (const role of ['student','instructor']) {
 const p=await b.newPage({viewport:{width:390,height:844}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(role=>{localStorage.setItem('user',JSON.stringify({id:'507f1f77bcf86cd799439011',name:'UI Test',role}));localStorage.setItem('accessToken','fixture');},role);
 await p.route('**/api/**',async r=>{const u=new URL(r.request().url());let data=[];
 if(u.pathname==='/api/attendance')data=[{_id:'507f1f77bcf86cd799439014',studentName:'UI Test',instructor:'UI Test',date:'29/10/2026',className:'Test',status:'Có mặt',updatedAt:new Date().toISOString()}];
 if(u.pathname.endsWith('/details'))data={date:'29/10/2026',recordedAt:null,location:null};
 await r.fulfill({json:data});});
 await p.goto('http://localhost:3100/dashboard/'+role);
 await openMenu(p);await p.getByRole('button',{name:'Lịch sử điểm danh',exact:true}).click();await p.getByRole('button',{name:/Xem chi tiết/}).click();await p.getByRole('dialog').waitFor();await p.getByText('Không có dữ liệu vị trí',{exact:true}).waitFor();await p.getByRole('button',{name:'Đóng chi tiết'}).click();assert.deepEqual(errors,[]);await p.close();
 } console.log('PASS student/instructor mobile attendance details and legacy GPS fallback');}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
