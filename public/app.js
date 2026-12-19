const WHATSAPP_NUMBER="917020670739";
const API="/api/shop";
const CATS=["Clothing","Personalized Gifts","Resin Art","Bouquets","Accessories","Gift Hampers","Chocolates"];
let products=[];
const $=i=>document.getElementById(i);
let cart = [];
let activeCat="All";
function money(n){return Number(n)<=0?"Price on request":"₹"+Number(n).toLocaleString("en-IN")}
function renderProducts(){
 const q=document.getElementById("search").value.toLowerCase();
 const list=products.filter(p=>(activeCat==="All"||p.cat===activeCat)&&(`${p.name} ${p.cat} ${p.desc||""}`).toLowerCase().includes(q));
 const grid=document.getElementById("productGrid");
 grid.innerHTML=list.length?list.map(p=>`<article class="card"><div class="product-art">${p.image?`<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" onerror="this.remove()">`:"🎀"}<span class="badge">${escapeHtml(p.cat)}</span></div><div class="card-body"><h3>${escapeHtml(p.name)}</h3><div class="desc">${escapeHtml(p.desc||"Handmade with care.")}</div><div class="price-row"><span class="price">${money(p.price)}</span><button class="add" onclick="openProduct(${p.id})">${p.price>0?"VIEW / BUY":"ENQUIRE"}</button></div></div></article>`).join(""):`<div class="empty">No products found. Try another category or search.</div>`;
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.querySelectorAll("#filters .chip").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("#filters .chip").forEach(x=>x.classList.remove("active"));b.classList.add("active");activeCat=b.dataset.cat;renderProducts()}));

let admin=false, adminTm, ckItems=[], orderKey=null, lfData=null, lfKey=null, saving=false, tabSeq=0;
const wa=msg=>'https://wa.me/'+WHATSAPP_NUMBER+'?text='+encodeURIComponent(msg);
async function api(a,d={}){
 const response=await fetch(API,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({a,...d})});
 const j=await response.json().catch(()=>({error:'Backend unavailable.'}));
 if(!response.ok){const error=new Error(j.error||'Request failed.');error.status=response.status;throw error;}
 return j;
}
function toast(s){const t=$('toast');t.textContent=s;t.style.display='block';clearTimeout(t._timer);t._timer=setTimeout(()=>t.style.display='none',3500);}
async function loadProducts(){
 try {products=await api('products');cart=cart.flatMap(item=>{const p=products.find(p=>p.id===item.id&&p.price>0);return p?[{...p,qty:item.qty}]:[];});renderProducts();renderCart();return true;}
 catch(e){$('productGrid').innerHTML='<div class="empty">Catalogue temporarily unavailable. Please contact us on WhatsApp.</div>';toast(e.message);return false;}
}
function openWA(message){location.assign(wa(message));}
async function enquireProduct(id){
 const p=products.find(x=>x.id===id);if(!p)return;
 let msg='Hello Sanika Creation! I would like to enquire about '+p.name+'.';
 try{const r=await api('enquiry',{id});msg+='\nEnquiry reference: '+r.id;}catch(e){toast('Opening WhatsApp directly. Enquiry could not be recorded.');}
 openWA(msg);
}
$('contactBtn').href=wa('Hello Sanika Creation! I have a custom order enquiry.');
$('contactBtn').addEventListener('click',async e=>{
 e.preventDefault();let msg='Hello Sanika Creation! I would like to enquire about handmade products and custom orders.';
 try{const r=await api('enquiry');msg+='\nEnquiry reference: '+r.id;}catch{}
 openWA(msg);
});
function addToCart(id){
 const p=products.find(x=>x.id===id);if(!p||p.price<=0)return;
 const item=cart.find(x=>x.id===id);
 if(item){item.qty=Math.min(99,item.qty+1);}else if(cart.length<30){cart.push({...p,qty:1});}else{toast('Maximum 30 product types per request.');return;}
 renderCart();toast('Added to your bag');
}
function renderCart(){
 $('cartCount').textContent=cart.reduce((a,b)=>a+b.qty,0);
 $('cartItems').innerHTML=cart.length?cart.map(p=>`<div class="cart-item"><div><b>${escapeHtml(p.name)}</b><small>${money(p.price)} each</small></div><div class="qty"><button onclick="changeQty(${p.id},-1)">−</button>${p.qty}<button onclick="changeQty(${p.id},1)">+</button></div></div>`).join(''):"<p style='color:#786d70'>Your bag is empty.</p>";
 $('cartTotal').textContent=cart.length?money(cart.reduce((a,b)=>a+b.price*b.qty,0)):'₹0';
}
function changeQty(id,n){const p=cart.find(x=>x.id===id);if(p){p.qty=Math.min(99,p.qty+n);if(p.qty<=0)cart=cart.filter(x=>x.id!==id);}renderCart();}
function openCart(){$('cartPanel').classList.add('open');}function closeCart(){$('cartPanel').classList.remove('open');}
function checkout(){if(!cart.length){toast('Your bag is empty');return;}ckItems=cart.map(p=>({...p}));openPay();}
function openProduct(id){
 const p=products.find(x=>x.id===id);if(!p){toast('Product not found.');return;}
 $('viewBody').innerHTML=`${p.image?`<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}">`:''}<h2>${escapeHtml(p.name)}</h2><p class="desc">${escapeHtml(p.desc)}</p><b>${money(p.price)}</b><div class="modal-actions" style="flex-wrap:wrap"><button class="outline" onclick="copyLink(${id})">Copy link</button><button class="outline" onclick="enquireProduct(${id})">Enquire</button>${p.price>0?`<button class="outline" onclick="addToCart(${id});$('viewModal').classList.remove('show')">Add to bag</button><button class="btn btn-dark" onclick="buyNow(${id})">BUY NOW</button>`:''}</div>`;
 $('viewModal').classList.add('show');
}
async function copyLink(id){try{await navigator.clipboard.writeText(location.origin+'/?p='+id);toast('Product link copied');}catch{toast('Copy the product URL from the address bar.');}}
function buyNow(id){const p=products.find(x=>x.id===id);if(!p||p.price<=0)return;ckItems=[{...p,qty:1}];$('viewModal').classList.remove('show');openPay();}
function openPay(){
 orderKey=crypto.randomUUID();
 const tot=ckItems.reduce((a,p)=>a+p.price*p.qty,0);
 $('payBody').innerHTML=`<h2>Checkout</h2><p style="font-size:13px">${ckItems.map(p=>escapeHtml(p.name)+' × '+p.qty).join('<br>')}</p><b>Estimated total ${money(tot)}</b><p class="desc" style="margin-top:12px">Confirm availability, delivery details and payment directly with Sanika Creation on WhatsApp. No online payment is collected here.</p><div class="modal-actions"><button class="outline" onclick="$('payModal').classList.remove('show')">Cancel</button><button class="btn btn-dark" id="placeOrderBtn" onclick="placeOrder()">CONTINUE ON WHATSAPP</button></div>`;
 closeCart();$('payModal').classList.add('show');
}
async function placeOrder(){
 if(saving)return;saving=true;const b=$('placeOrderBtn');b.disabled=true;
 try{
  const r=await api('order',{key:orderKey,items:ckItems.map(({id,qty})=>({id,qty}))});
  const msg='Hello Sanika Creation! I would like to place order request #'+r.id+'\n'+r.items.map(p=>p.name+' × '+p.qty+' (₹'+p.price+' each)').join('\n')+'\nCatalogue total: ₹'+r.total+'\nPlease confirm availability, delivery and payment.';
  $('payBody').innerHTML=`<h2>Order request saved</h2><p class="desc">Send your request on WhatsApp to confirm your order and payment. Nothing has been charged.</p><p><b>Total ${money(r.total)}</b></p><a class="btn btn-dark" href="${escapeHtml(wa(msg))}" target="_blank" rel="noopener noreferrer">OPEN WHATSAPP</a><div class="modal-actions"><button class="outline" onclick="$('payModal').classList.remove('show')">Close</button></div>`;
  cart=[];renderCart();
 }catch(e){toast(e.message);b.disabled=false;}finally{saving=false;}
}
function openLetter(){$('letterModal').classList.add('show');$('qrResult').style.display='none';}
function closeLetter(){$('letterModal').classList.remove('show');}
$('letterForm').addEventListener('submit',e=>{
 e.preventDefault();lfData={to:$('letterTo').value.trim(),from:$('letterFrom').value.trim(),msg:$('letterMessage').value.trim()};if(!lfData.msg)return;
 lfKey=crypto.randomUUID();const q=$('qrResult');q.style.display='block';q.innerHTML='<b>Digital envelope · ₹9</b><p>Arrange payment with Sanika Creation on WhatsApp. Your note will open only after the owner approves it.</p><button class="btn btn-dark" id="submitLetterBtn" onclick="submitLetter()">GET MY QR</button>';
});
async function submitLetter(){
 if(saving)return;saving=true;const b=$('submitLetterBtn');b.disabled=true;
 try{
  const r=await api('lifafa',{...lfData,key:lfKey});
  const msg='Hello Sanika Creation! Please confirm my ₹9 digital envelope payment. Reference: '+r.id;
  $('qrResult').innerHTML=`<b>Your digital envelope QR</b><img alt="QR code for your digital envelope" src="${escapeHtml(r.qr)}"><p>Save the QR or share the link. The note will be visible once the owner confirms payment.</p><p><a href="${escapeHtml(r.link)}" target="_blank" rel="noopener noreferrer">Open envelope link</a></p><a class="btn btn-dark" href="${escapeHtml(wa(msg))}" target="_blank" rel="noopener noreferrer">CONFIRM ON WHATSAPP</a>`;
 }catch(e){toast(e.message);b.disabled=false;}finally{saving=false;}
}
function closeAdminLogin(){$('adminLoginModal').classList.remove('show');}
function showLogin(){$('adminLoginError').style.display='none';$('adminPassword').value='';$('adminLoginModal').classList.add('show');}
async function openAdminLogin(){
 try{await api('session');admin=true;openAdmin();}catch{admin=false;showLogin();}
}
$('adminLoginForm').addEventListener('submit',async e=>{
 e.preventDefault();const er=$('adminLoginError'),pw=$('adminPassword'),b=e.currentTarget.querySelector('button[type=submit]');b.disabled=true;
 try{const r=await api('login',{p:pw.value});admin=true;pw.value='';closeAdminLogin();openAdmin();clearTimeout(adminTm);adminTm=setTimeout(()=>{admin=false;closeAdmin();toast('Admin session expired.');},r.expiresIn*1000);}
 catch(x){er.textContent=x.message;er.style.display='block';pw.value='';}finally{b.disabled=false;}
});
function openAdmin(){if(!admin){showLogin();return;}$('adminModal').classList.add('show');tab('add');}
function closeAdmin(){$('adminModal').classList.remove('show');}
async function logoutAdmin(){
 try{await api('logout');admin=false;clearTimeout(adminTm);closeAdmin();toast('Logged out');}catch(e){toast('Logout failed. Please retry.');}
}
function adminError(e){toast(e.message);if(e.status===401){admin=false;closeAdmin();showLogin();}}
const shrink=f=>new Promise((resolve,reject)=>{
 if(!f.type.startsWith('image/')||f.size>10000000){reject(new Error('Choose an image under 10 MB.'));return;}
 const fr=new FileReader();fr.onerror=()=>reject(new Error('Image could not be read.'));
 fr.onload=()=>{const im=new Image();im.onerror=()=>reject(new Error('Invalid image.'));im.onload=()=>{
  try{const k=Math.min(1,700/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.72));}catch{reject(new Error('Image processing failed.'));}
 };im.src=fr.result;};fr.readAsDataURL(f);
});
function productForm(p){
 const b=$('admBody');
 b.innerHTML=`<form id="productForm"><div class="field"><label>Product name *</label><input id="aN" maxlength="60" value="${escapeHtml(p?.name||'')}" required></div><div class="field"><label>Price (₹; 0 = price on request) *</label><input id="aP" type="number" min="0" max="1000000" step=".01" value="${p?.price??''}" required></div><div class="field"><label>Category</label><select id="aC">${CATS.map(c=>`<option ${c===p?.cat?'selected':''}>${c}</option>`).join('')}</select></div><div class="field"><label>Photo</label>${p?.image?`<img src="${escapeHtml(p.image)}" style="width:90px;max-height:90px;object-fit:cover" alt="Current photo"><label><input type="checkbox" id="removeImg"> Remove current photo</label>`:''}<input id="aF" type="file" accept="image/*"></div><div class="field"><label>Description</label><textarea id="aD" rows="2" maxlength="140">${escapeHtml(p?.desc||'')}</textarea></div><button class="btn btn-dark" type="submit">${p?'UPDATE PRODUCT':'SAVE PRODUCT'}</button>${p?' <button class="outline" type="button" onclick="tab(\'prod\')">Cancel</button>':''}</form>`;
 $('productForm').onsubmit=async e=>{
  e.preventDefault();const btn=e.currentTarget.querySelector('button[type=submit]');btn.disabled=true;
  try{const f=$('aF').files[0];await api(p?'edit':'add',{id:p?.id,name:$('aN').value.trim(),price:Number($('aP').value),cat:$('aC').value,desc:$('aD').value.trim(),img:f?await shrink(f):'',removeImage:!f&&$('removeImg')?.checked===true});toast('Product saved');await loadProducts();tab('prod');}
  catch(x){adminError(x);btn.disabled=false;}
 };
}
function editP(id){const p=products.find(x=>x.id===id);if(p)productForm(p);}
async function delP(id){if(!confirm('Remove this product from the shop?'))return;try{await api('del',{id});await loadProducts();tab('prod');toast('Product removed');}catch(e){adminError(e);}}
async function adminUpdate(a,data,k,page){try{await api(a,data);tab(k,page);}catch(e){adminError(e);}}
const date=x=>new Date(x).toLocaleString('en-IN');
function pagination(k,page,r){return `<div class="modal-actions">${page>0?`<button class="outline" onclick="tab('${k}',${page-1})">Previous</button>`:''}${r.length===50?`<button class="outline" onclick="tab('${k}',${page+1})">Next</button>`:''}</div>`;}
async function tab(k,page=0){
 const b=$('admBody'),sequence=++tabSeq;document.querySelectorAll('.atab').forEach(x=>x.classList.toggle('active',x.dataset.k===k));
 if(k==='add'){productForm();return;}
 b.textContent='Loading…';
 try{
  if(k==='prod'){
   const r=await api('products');if(sequence!==tabSeq)return;products=r;renderProducts();
   b.innerHTML=r.length?r.map(p=>`<div class="ol"><b>${escapeHtml(p.name)}</b> · ${money(p.price)}<br><a href="/?p=${p.id}" target="_blank" rel="noopener">Product link</a><br><button class="outline" onclick="copyLink(${p.id})">Copy link</button> <button class="outline" onclick="editP(${p.id})">Edit / price</button> <button class="outline" onclick="delP(${p.id})">Delete</button></div>`).join(''):'<p>No products yet.</p>';return;
  }
  const r=await api(k==='ord'?'orders':k==='enq'?'enquiries':'lifafas',{page});if(sequence!==tabSeq)return;
  if(k==='ord')b.innerHTML=r.length?r.map(o=>`<div class="ol"><b>Request #${escapeHtml(o.id)}</b> · ${date(o.t)}<br>${o.items.map(i=>escapeHtml(i.name)+' × '+i.qty).join(', ')}<br><b>${money(o.total)}</b> · ${o.paid?'Paid (owner-confirmed)':'Payment not confirmed'}<br><select aria-label="Order status" onchange="adminUpdate('orderStatus',{id:'${o.id}',status:this.value},'ord',${page})">${['pending','confirmed','completed','cancelled'].map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select> <button class="outline" onclick="adminUpdate('okOrder',{id:'${o.id}',paid:${!o.paid}},'ord',${page})">${o.paid?'Mark unpaid':'Mark paid'}</button></div>`).join(''):'<p>No order requests yet.</p>';
  if(k==='enq')b.innerHTML=r.length?r.map(o=>`<div class="ol"><b>${escapeHtml(o.product_name||'General / custom enquiry')}</b> · ${date(o.t)}<br>Reference: ${escapeHtml(o.id)}<br>Status: ${escapeHtml(o.status)} · <button class="outline" onclick="adminUpdate('enquiryStatus',{id:'${o.id}',status:'${o.status==='new'?'handled':'new'}'},'enq',${page})">${o.status==='new'?'Mark handled':'Reopen'}</button></div>`).join(''):'<p>No WhatsApp enquiry requests yet.</p>';
  if(k==='lf')b.innerHTML=r.length?r.map(o=>`<div class="ol"><b>${escapeHtml(o.id)}</b> · ${date(o.t)}<br>To: ${escapeHtml(o.to)} · From: ${escapeHtml(o.from)}<br>${escapeHtml(o.msg)}<br>${o.ok?'Approved':'Pending payment confirmation'} · <button class="outline" onclick="adminUpdate('okLifafa',{id:'${o.id}',ok:${!o.ok}},'lf',${page})">${o.ok?'Revoke approval':'Approve after payment'}</button></div>`).join(''):'<p>No envelopes yet.</p>';
  b.innerHTML+=pagination(k,page,r);
 }catch(e){if(sequence===tabSeq){b.textContent=e.message;adminError(e);}}
}
$('year').textContent=new Date().getFullYear();
renderCart();

const io=new IntersectionObserver(e=>e.forEach(x=>{if(x.isIntersecting){x.target.classList.add("in");io.unobserve(x.target)}}),{threshold:.12});
const rv=()=>document.querySelectorAll(".section-head,.card,.feature,.hero-copy,.about>div,.letter-layout>div,.letter-section .letter-points").forEach(el=>{if(!el.classList.contains("rv")){el.classList.add("rv");io.observe(el)}});
rv();new MutationObserver(rv).observe($("productGrid"),{childList:true});

(async()=>{
 await loadProducts();rv();const q=new URLSearchParams(location.search);
 if(q.get("p"))openProduct(Number(q.get("p")));
 if(q.get("l")){
  $("viewBody").innerHTML='<h2>💌 A note for you</h2><p id="lfT">Opening…</p>';$("viewModal").classList.add("show");
  try{const r=await api("lifafaGet",{id:q.get("l")});$("lfT").textContent=r.ok?(r.to?"To: "+r.to+"\n":"")+r.msg+(r.from?"\n\n— "+r.from:""):"This envelope is awaiting payment confirmation. Please check again soon.";$("lfT").style.whiteSpace="pre-wrap";}catch(e){$("lfT").textContent=e.message;}
 }
})();
document.querySelectorAll(".modal-bg").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.remove("show")}));
(()=>{const c=$("crafts"),E=["🧵","🪡","✂️","🌸","🧶","🎀","🪢","🌷"];for(let i=0;i<14;i++){const s=document.createElement("span");s.textContent=E[i%E.length];s.style.cssText=`left:${Math.random()*100}%;font-size:${16+Math.random()*18}px;animation-duration:${14+Math.random()*14}s;animation-delay:${-Math.random()*20}s`;c.appendChild(s)}
const th=$("thr");addEventListener("scroll",()=>{const p=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);th.firstElementChild.style.width=p*100+"%";th.lastElementChild.style.left=p*100+"%"},{passive:true});
addEventListener("click",e=>{for(let i=0;i<7;i++){const s=document.createElement("span");s.className="bst";s.textContent=["🌸","🧵","✨","🪡"][i%4];s.style.left=e.clientX+"px";s.style.top=e.clientY+"px";s.style.setProperty("--dx",(Math.random()*120-60)+"px");s.style.setProperty("--dy",(-30-Math.random()*80)+"px");document.body.appendChild(s);setTimeout(()=>s.remove(),900)}})})();

