/* eslint-disable @typescript-eslint/no-require-imports */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const widths=[320,375,390,430,768,1024,1440];
const base=process.env.UI_BASE_URL||'http://localhost:3100';
const ids={student:'507f1f77bcf86cd799439011',instructor:'507f1f77bcf86cd799439012',admin:'507f1f77bcf86cd799439013',class:'507f1f77bcf86cd799439021'};
const long='Nội dung tên lớp và học phần rất dài để kiểm tra cách xuống dòng trên thiết bị di động';
const cls={_id:ids.class,name:long,subject:'Lập trình ứng dụng web và hệ thống thông tin',major:'Kỹ thuật phần mềm',instructor:'UI Instructor',students:['UI Student','Sinh viên có họ và tên rất dài để kiểm tra'],shift:'Ca 1',scheduleDays:['Thứ 5'],startDate:'2026-11-01',totalSessions:12,maxStudents:40,room:'A.101 – Cơ sở đào tạo',status:'Hoạt động',description:long.repeat(3),createdAt:'2026-11-01T00:00:00Z'};
const users=['student','instructor','admin'].map(role=>({_id:ids[role],id:ids[role],name:'UI '+role[0].toUpperCase()+role.slice(1),username:'ui_'+role,email:'diachi.email.ratdai.de.kiemtra.responsive.'+role+'@example.invalid',password:'never-used',role,status:'active',major:cls.major}));
const attendance={_id:'507f1f77bcf86cd799439031',studentId:ids.student,studentName:'UI Student',instructor:'UI Instructor',classId:cls._id,className:cls.name,subjectName:cls.subject,date:'05/11/2026',status:'Có mặt',method:'face',recordedAt:'2026-11-05T03:15:42Z',updatedAt:'2026-11-05T03:15:42Z',note:long};
const assignment={_id:'507f1f77bcf86cd799439041',classId:cls._id,className:cls.name,subject:cls.subject,instructorName:'UI Instructor',instructorId:ids.instructor,title:'Bài tập ứng dụng thực hành có tiêu đề dài để kiểm tra giao diện',description:long.repeat(3),dueAt:'2026-12-10T10:00:00Z',createdAt:'2026-11-01T00:00:00Z',maxScore:10,attachments:[],submissions:[{_id:'507f1f77bcf86cd799439042',studentName:'UI Student',studentUsername:'ui_student',submittedAt:'2026-11-05T03:00:00Z',file:{url:'/uploads/test.pdf',originalName:'Bai_lam_co_ten_tep_rat_dai_de_kiem_tra.pdf',size:2048},feedback:long,grade:8}]};
async function fixture(page,role) {
 await page.addInitScript(user=>{localStorage.setItem('user',JSON.stringify(user));localStorage.setItem('accessToken','ui-fixture');localStorage.setItem('theme','light');},users.find(u=>u.role===role));
 await page.route('**/api/**',async route=>{
  assert.equal(route.request().method(),'GET','Responsive tests must not mutate application data');
  const u=new URL(route.request().url());let data=[];
  if(u.pathname==='/api/auth/users')data=users;
  if(u.pathname==='/api/face/profile')data={enrolled:false};
  if(u.pathname==='/api/classes')data=[cls];
  if(u.pathname==='/api/majors')data=[{_id:'major',name:cls.major,code:'KTPM',description:long,status:'Hoạt động'}];
  if(u.pathname==='/api/subjects')data=[{_id:'subject',name:cls.subject,code:'WEB101',description:long,status:'Hoạt động'}];
  if(u.pathname==='/api/attendance')data=[attendance];
  if(u.pathname.endsWith('/details'))data={...attendance,location:{latitude:10.8,longitude:106.7,accuracy:12,address:'Số 123, đường có tên rất dài, phường và quận cũng có tên dài, Thành phố Hồ Chí Minh, Việt Nam. '+long}};
  if(u.pathname==='/api/sessions')data=[];
  if(u.pathname==='/api/assignments')data=[assignment];
  if(u.pathname==='/api/user/avatar')data={avatarUrl:null};
  await route.fulfill({json:data});
 });
}
async function nav(page,label) {
 const menu=page.getByRole('button',{name:'Mở menu',exact:true});
 if(await menu.isVisible())await menu.click();
 await page.getByRole('navigation').getByRole('button',{name:label,exact:true}).click();
 await page.waitForTimeout(70);
}
async function overflow(page) {
 return page.evaluate(()=>{
 const w=innerWidth;const overflow=document.documentElement.scrollWidth>w+1;
 const elements=overflow?Array.from(document.querySelectorAll('main *')).filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>w+1&&!e.closest('.lms-table-viewport,.lms-calendar-scroll')}).slice(0,5).map(e=>({tag:e.tagName,cls:e.className,right:Math.round(e.getBoundingClientRect().right),text:e.textContent.slice(0,70)})):[];
 const local = Array.from(document.querySelectorAll(w < 1024 ? '.lms-table-viewport,.lms-modal-panel' : '.lms-modal-panel')).filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2).map(e=>({cls:e.className,client:e.clientWidth,scroll:e.scrollWidth})); return {overflow:overflow||local.length>0,scroll:document.documentElement.scrollWidth,width:w,elements,local};
 });
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const output=path.resolve('../artifacts/responsive');await fs.mkdir(output,{recursive:true});const failures=[];let checks=0;
 const tabs={student:['Tổng quan','Lớp học','Lịch học','Bài tập online','Điểm danh','Lịch sử điểm danh','Cá nhân'],instructor:['Lịch giảng dạy','Quản lý lớp học','Điểm danh','Lịch sử điểm danh','Quản lý buổi học','Bài tập','Thông tin cá nhân'],admin:['Tổng quan','Tài khoản','Chuyên ngành','Môn học','Lớp học','Thông tin cá nhân']};
 try{
 for(const role of Object.keys(tabs))for(const width of widths){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await fixture(page,role);await page.goto(base+'/dashboard/'+role);await page.locator('main > header').waitFor();
  const menu=page.getByRole('button',{name:'Mở menu',exact:true});assert.equal(await menu.isVisible(),width<1024);
  if(width<1024){await menu.click();await page.getByRole('button',{name:'Đóng menu',exact:true}).waitFor();await page.keyboard.press('Escape');await page.waitForTimeout(30);assert(await menu.evaluate(e=>e===document.activeElement),'Menu restores keyboard focus');}
  for(const tab of tabs[role]){
   await nav(page,tab);
   const attendancePhotoMenu = page.getByRole('button', {name: /quản lý ảnh điểm danh|xác thực khuôn mặt|điểm danh bằng ảnh/i});
   assert.equal(await attendancePhotoMenu.count(), 0, role + ': obsolete attendance actions are absent');
   if (role === 'student' && tab === 'Điểm danh') {
    const qr = page.getByRole('button', {name: 'Quét mã QR', exact: true});
    const face = page.getByRole('button', {name: 'Quét khuôn mặt', exact: true});
    await qr.waitFor();
    await face.click();
    await page.getByRole('button', {name: 'Đăng ký khuôn mặt', exact: true}).click();
    await page.getByText('Chưa đăng ký', {exact:true}).waitFor();
    await nav(page, 'Điểm danh');
    await qr.click();
    await page.getByRole('button', {name: 'Bật camera', exact: true}).waitFor();
   }
   if (role === 'instructor' && tab === 'Điểm danh') {
    await page.getByRole('button', {name: 'Mở buổi và tạo QR', exact: true}).waitFor();
   }
   if(role==='instructor'&&tab==='Quản lý buổi học'){const select=page.locator('main select').first();await select.selectOption(cls._id);}
   if(tab==='Bài tập online'||tab==='Bài tập'){
    const assignments = role === 'instructor' ? page.getByRole('table',{name:'Bài tập đã giao',exact:true}) : page.locator('main article');
    await assignments.getByRole('button',{name:'Xem chi tiết',exact:true}).first().click();
    await page.getByRole('button',{name:/Quay lại danh sách/}).waitFor();
    if(role==='student'){
     const visible=await page.locator('.lms-assignment-banner').evaluate(el=>{const outer=el.getBoundingClientRect(),title=el.querySelector('h2').getBoundingClientRect();return title.top>=outer.top&&title.bottom<=outer.bottom;});assert(visible,'Long assignment title must remain inside its banner');
     if(width===320)await page.screenshot({path:path.join(output,'student-mobile-assignment-detail.png'),fullPage:true});
    }
    const detail=await overflow(page);checks++;if(detail.overflow)failures.push({role,width,tab:'Chi tiết bài tập',...detail});
    if(role==='instructor') {await page.locator('main').getByRole('button',{name:'Sửa',exact:true}).first().click();await page.getByRole('dialog').waitFor();const form=await overflow(page);if(form.overflow)failures.push({role,width,tab:'Sửa bài tập',...form});await page.keyboard.press('Escape');}
    await page.getByRole('button',{name:/Quay lại danh sách/}).click();
   }
   if(role==='instructor'&&tab==='Quản lý lớp học'){
    await page.locator('main').getByRole('button',{name:/Chi tiết/}).first().click();await page.getByRole('dialog').waitFor();const r=await overflow(page);if(r.overflow)failures.push({role,width,tab:'Chi tiết lớp học',...r});await page.keyboard.press('Escape');
   }
   if(tab.includes('Lịch sử điểm danh')){await page.getByRole('button',{name:/Xem chi tiết/}).first().click();await page.getByRole('dialog',{name:'Chi tiết điểm danh',exact:true}).waitFor();const r=await overflow(page);if(r.overflow)failures.push({role,width,tab:'GPS popup',...r});const close=page.getByRole('button',{name:'Đóng chi tiết',exact:true});const b=await close.boundingBox();assert(b.width>=43.99&&b.height>=43.99);await page.keyboard.press('Escape');}
   if(role==='admin'&&['Tài khoản','Chuyên ngành','Môn học','Lớp học'].includes(tab)&&(width===320||width===1440)){
    const names={'Tài khoản':'Thêm người dùng','Chuyên ngành':'Thêm chuyên ngành','Môn học':'Thêm môn học','Lớp học':'Thêm lớp học'};
    const add=page.getByRole('button',{name:new RegExp(names[tab],'i')});if(await add.count()){
      await add.first().click();const dialog=page.getByRole('dialog');await dialog.waitFor();const r=await overflow(page);if(r.overflow)failures.push({role,width,tab:tab+' form',...r});if(width===320)await dialog.screenshot({path:path.join(output,'admin-mobile-'+tab+'.png')});
      if(tab==='Lớp học'){await dialog.getByPlaceholder('Nhập nhanh tên sinh viên...').fill('Sinh viên kiểm thử');await dialog.getByRole('button',{name:'Thêm',exact:true}).click();await dialog.getByRole('button',{name:'Xóa Sinh viên kiểm thử khỏi danh sách lớp',exact:true}).click();}
      const last=dialog.locator('button,input,select,textarea').last();await last.focus();await page.keyboard.press('Tab');assert(await dialog.evaluate(e=>e.contains(document.activeElement)),'Focus remains in modal');
      await page.keyboard.press('Escape');await page.waitForTimeout(30);
    }
   }
   const r=await overflow(page);checks++;if(r.overflow){failures.push({role,width,tab,...r});await page.screenshot({path:path.join(output,role+'-'+width+'-'+tabs[role].indexOf(tab)+'-overflow.png'),fullPage:true});}
   if(width===375&&(tab==='Cá nhân'||tab==='Thông tin cá nhân'))await page.screenshot({path:path.join(output,role+'-mobile-profile.png'),fullPage:true});
   if(width===1440&&tab===tabs[role][0])await page.screenshot({path:path.join(output,role+'-desktop.png'),fullPage:true});
  }
  if(errors.length)failures.push({role,width,errors});await page.close();
 }
 for(const width of widths){const page=await browser.newPage({viewport:{width,height:900}});for(const route of ['/','/login','/register']){await page.goto(base+route);const r=await overflow(page);checks++;if(r.overflow)failures.push({role:'public',width,tab:route,...r});}await page.close();}
 console.log(JSON.stringify({checks,failures,output},null,2));assert.equal(failures.length,0,'Fix all responsive failures');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

