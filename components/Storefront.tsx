'use client';
import {useEffect,useMemo,useState} from 'react';
import {initialProducts,Product,money} from '@/lib/catalog';
type Cart=Record<string,number>;
export default function Storefront(){
 const [products,setProducts]=useState<Product[]>(initialProducts),[cart,setCart]=useState<Cart>({}),[query,setQuery]=useState(''),[size,setSize]=useState('all'),[showCheckout,setShowCheckout]=useState(false),[notice,setNotice]=useState('');
 const [customer,setCustomer]=useState({name:'',mobile:'',email:'',address:'',city:'',state:'',pincode:'',notes:'',payment_method:''});
 const [submitting,setSubmitting]=useState(false);
 useEffect(()=>{const saved=localStorage.getItem('rangoli-cart');if(saved)setCart(JSON.parse(saved));fetch('/api/products').then(r=>r.ok?r.json():null).then(d=>{if(d?.products?.length)setProducts(d.products)}).catch(()=>{});},[]);
 useEffect(()=>{localStorage.setItem('rangoli-cart',JSON.stringify(cart));},[cart]);
 const visible=useMemo(()=>products.filter(p=>p.availability&&(`${p.product_id} ${p.product_name}`.toLowerCase().includes(query.toLowerCase()))&&(size==='all'||p.size===size)),[products,query,size]);
 const lines=products.filter(p=>cart[p.product_id]>0).map(p=>{const q=cart[p.product_id],unit=p.special_quantity&&p.special_price&&q>=p.special_quantity?p.special_price:p.regular_price;return {...p,quantity:q,unit,total:q*unit}});
 const subtotal=lines.reduce((a,p)=>a+p.total,0);const discount=subtotal>5000?subtotal*.10:subtotal>2500?subtotal*.05:0;const total=subtotal-discount;const count=Object.values(cart).reduce((a,b)=>a+b,0);
 const add=(id:string)=>setCart(c=>({...c,[id]:(c[id]||0)+1}));
 function sendOrderToWhatsApp(){
  const form=document.getElementById('checkout-form') as HTMLFormElement|null;
  if(!form?.reportValidity())return;
  if(!lines.length){setNotice('Your cart is empty. Please add a product before sending your order.');return;}
  const itemDetails=lines.map(p=>`• ${p.product_id} - ${p.product_name} (${p.size}) | Qty: ${p.quantity} | ${money(p.total)}`).join('\n');
  const address=[customer.address,customer.city,customer.state,customer.pincode].filter(Boolean).join(', ');
  const message=[
   'Hello Rangoli Mats, I would like to place the following order:',
   '',
   'CUSTOMER DETAILS',
   `Name: ${customer.name}`,
   `Phone: ${customer.mobile}`,
   `Email: ${customer.email}`,
   `Delivery address: ${address}`,
   `Payment preference: ${customer.payment_method}`,
   `Special instructions: ${customer.notes.trim()||'None'}`,
   '',
   'ORDER ITEMS',
   itemDetails,
   '',
   `Subtotal: ${money(subtotal)}`,
   `Discount: ${money(discount)}`,
   `ORDER TOTAL: ${money(total)}`,
   '',
   'Please confirm availability and the order.'
  ].join('\n');
  const whatsappNumber=(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER||'919052345402').replace(/\\D/g,'');
  const url=`https://api.whatsapp.com/send?phone=${whatsappNumber}&text=${encodeURIComponent(message)}`;
  // Use a temporary link click to make the new tab open directly from the user's click.
  const link=document.createElement('a');
  link.href=url;
  link.target='_blank';
  link.rel='noopener noreferrer';
  link.style.display='none';
  document.body.appendChild(link);
  link.click();
  link.remove();
 }
 async function submitOrder(e:React.FormEvent){e.preventDefault();if(submitting)return;if(!lines.length){setNotice('Your cart is empty. Please add a product before placing an order.');return;}setSubmitting(true);setNotice('Submitting order…');const payload={customer,items:lines.map(p=>({product_id:p.product_id,quantity:p.quantity})),payment_method:customer.payment_method};try{const r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const d=await r.json().catch(()=>({error:'The server returned an unreadable response. Please try again.'}));if(!r.ok)throw new Error(d.error||`Order could not be submitted (HTTP ${r.status}).`);setNotice(`Thank you! Your order ${d.order_number} has been received successfully. We will contact you by phone or WhatsApp shortly to confirm the order and payment details. Please keep your order number for reference.`);setCart({});setShowCheckout(false);}catch(err){setNotice(err instanceof Error?err.message:'Something went wrong. Please try again.');}finally{setSubmitting(false);}}
 const whatsapp=`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER||'919052345402'}?text=${encodeURIComponent('Hello Arathi, I would like to enquire about Rangoli Mats.')}`;
 return <><header style={{background:'#8b3150',color:'white',padding:'14px 0'}}><div className="wrap" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}><a href="#home" style={{fontSize:23,fontWeight:800}}>🌸 Rangoli Mats</a><nav style={{display:'flex',gap:18,fontWeight:600}}><a href="#shop">Shop</a><a href="#about">About</a><a href="#contact">Contact</a><a href="#cart">Cart ({count})</a></nav></div></header>
 <main><section id="home" style={{background:'linear-gradient(120deg,#fff0d6,#f8dce3)',padding:'65px 0'}}><div className="wrap" style={{display:'grid',gridTemplateColumns:'1.3fr .7fr',alignItems:'center',gap:25}}><div><span className="pill">HANDMADE • REUSABLE • BEAUTIFUL</span><h1 style={{fontSize:'clamp(34px,5vw,58px)',lineHeight:1.08,color:'#7d2948',margin:'18px 0'}}>Beautiful Handmade Rangoli Mats for Every Occasion</h1><p style={{fontSize:18,lineHeight:1.6,maxWidth:620}}>Add colour, tradition and warmth to your home with our handmade woollen-thread Rangoli Mats.</p><a className="btn" href="#shop">Shop Now</a></div><div className="card" style={{padding:25,textAlign:'center',background:'#fff9ef'}}><div style={{fontSize:100}}>🌺</div><h2 style={{color:'#8b3150'}}>Made with love</h2><p className="muted">Perfect for festivals, weddings, pooja, housewarming, gifting and home décor.</p></div></div></section>
 <section id="shop" className="wrap" style={{paddingTop:45,paddingBottom:35}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'end',gap:12,flexWrap:'wrap'}}><div><span className="pill">OUR COLLECTION</span><h2 style={{fontSize:32,color:'#8b3150',margin:'10px 0'}}>Explore Rangoli Mats</h2><p className="muted">Choose your favourite design and add it to your cart.</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><input className="field" style={{width:190}} placeholder="Search product ID…" value={query} onChange={e=>setQuery(e.target.value)}/><select className="field" style={{width:175}} value={size} onChange={e=>setSize(e.target.value)}><option value="all">All sizes</option>{[...new Set(products.map(p=>p.size))].map(s=><option key={s}>{s}</option>)}</select></div></div>
 <div className="grid-products" style={{marginTop:22}}>{visible.map(p=><article className="card" key={p.product_id}><div style={{width:'100%',minHeight:190,height:'auto',background:'#fff',display:'flex',alignItems:'center',justifyContent:'center',overflow:'hidden',padding:6,boxSizing:'border-box'}}>{p.primary_image?<img src={p.primary_image} alt={p.product_name} loading="lazy" style={{display:'block',width:'100%',height:'auto',maxHeight:280,objectFit:'contain',objectPosition:'center'}}/>:<div style={{textAlign:'center',color:'#b78a91',minHeight:178,display:'grid',placeContent:'center'}}><div style={{fontSize:60}}>🌸</div><small>Product photo to be uploaded</small></div>}</div><div style={{padding:14}}><div style={{display:'flex',justifyContent:'space-between',gap:6}}><b>{p.product_id}</b>{p.special_price&&<span className="pill">Offer 3+</span>}</div><p style={{margin:'8px 0 4px',fontWeight:700}}>{p.product_name}</p><p className="muted" style={{margin:'4px 0 10px',fontSize:13}}>{p.size}</p><b style={{fontSize:18,color:'#8b3150'}}>{money(p.regular_price)}</b>{p.special_price&&<p style={{fontSize:12,color:'#39734d'}}>Buy 3 or more: {money(p.special_price)} each</p>}<button className="btn" style={{width:'100%',marginTop:10}} onClick={()=>add(p.product_id)}>Add to Cart</button></div></article>)}</div>
 </section>
 <section id="cart" style={{background:'#fff0e8',padding:'40px 0'}}><div className="wrap"><h2 style={{color:'#8b3150',fontSize:30}}>Your Shopping Cart ({count})</h2>{!lines.length?<p className="muted">Your cart is empty. Browse the collection to add a mat.</p>:<div className="card" style={{padding:18}}>{lines.map(p=><div key={p.product_id} style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',padding:'10px 0',borderBottom:'1px solid #eee'}}><div><b>{p.product_id}</b><div className="muted" style={{fontSize:13}}>{p.size} · {money(p.unit)} each</div></div><div style={{display:'flex',alignItems:'center',gap:8}}><button className="btn secondary" onClick={()=>setCart(c=>({...c,[p.product_id]:Math.max(0,c[p.product_id]-1)}))}>−</button><b>{p.quantity}</b><button className="btn secondary" onClick={()=>add(p.product_id)}>+</button><b style={{minWidth:75,textAlign:'right'}}>{money(p.total)}</b></div></div>)}<div style={{maxWidth:360,marginLeft:'auto',paddingTop:15,lineHeight:2}}><div style={{display:'flex',justifyContent:'space-between'}}>Subtotal <b>{money(subtotal)}</b></div><div style={{display:'flex',justifyContent:'space-between'}}>Discount <b style={{color:'#39734d'}}>−{money(discount)}</b></div><p className="muted" style={{fontSize:12,margin:'2px 0'}}>5% off on orders above ₹2,500 · 10% off on orders above ₹5,000</p><div style={{display:'flex',justifyContent:'space-between',fontSize:20,borderTop:'1px solid #ddd',marginTop:5,paddingTop:8}}>Total <b>{money(total)}</b></div><button className="btn" style={{width:'100%',marginTop:12}} onClick={()=>setShowCheckout(true)}>Proceed to Checkout</button></div></div>}</div></section>
 <section id="about" className="wrap" style={{padding:'45px 0'}}><h2 style={{color:'#8b3150',fontSize:30}}>Why choose our Rangoli Mats?</h2><div className="grid-products">{[['🧶','Handmade','Carefully crafted with woollen thread.'],['♻️','Reusable','Enjoy your favourite designs again and again.'],['🛡️','Anti-skid','Designed to stay in place during use.'],['💧','Washable','Gentle hand wash only.']].map(x=><div className="card" key={x[1]} style={{padding:20}}><div style={{fontSize:32}}>{x[0]}</div><h3>{x[1]}</h3><p className="muted">{x[2]}</p></div>)}</div></section>
 <section id="contact" style={{background:'#8b3150',color:'white',padding:'35px 0'}}><div className="wrap" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:20,flexWrap:'wrap'}}><div><h2>Let’s make your occasion colourful!</h2><p>Contact Arathi for product enquiries and orders.</p><p>WhatsApp: 9052345402</p></div><a className="btn" style={{background:'#25a65a'}} href={whatsapp} target="_blank" rel="noreferrer">Chat on WhatsApp</a></div></section></main>
 <footer style={{textAlign:'center',padding:18,color:'#806f73'}}>© {new Date().getFullYear()} Rangoli Mats · Handmade with love</footer>
 {notice&&<div role="status" style={{position:'fixed',bottom:18,left:'50%',transform:'translateX(-50%)',background:'#35242b',color:'white',padding:16,borderRadius:12,zIndex:20,maxWidth:'90%',textAlign:'center'}}>{notice}<button onClick={()=>setNotice('')} style={{marginLeft:12,color:'#ffd'}} aria-label="Dismiss">✕</button></div>}
 {showCheckout&&<div style={{position:'fixed',inset:0,background:'#160b0dcc',zIndex:30,overflowY:'auto',padding:15}}><div className="card" style={{maxWidth:650,margin:'25px auto',padding:24}}><div style={{display:'flex',justifyContent:'space-between'}}><h2 style={{color:'#8b3150',marginTop:0}}>Checkout</h2><button onClick={()=>setShowCheckout(false)}>✕</button></div><p className="muted">Order total: <b>{money(total)}</b>. Payment will be arranged offline.</p><form onSubmit={submitOrder} style={{display:'grid',gap:12}}>{[['name','Customer name'],['mobile','Mobile number'],['email','Email address'],['address','Delivery address'],['city','City'],['state','State'],['pincode','PIN code']].map(([k,label])=><label key={k}>{label}{k==='address'?<textarea className="field" required value={customer[k as keyof typeof customer]} onChange={e=>setCustomer(c=>({...c,[k]:e.target.value}))}/>:<input className="field" required type={k==='email'?'email':k==='mobile'?'tel':'text'} value={customer[k as keyof typeof customer]} onChange={e=>setCustomer(c=>({...c,[k]:e.target.value}))}/>}</label>)}<label>Payment preference<select className="field" required value={customer.payment_method} onChange={e=>setCustomer(c=>({...c,payment_method:e.target.value}))}><option value="" disabled>Select payment method</option><option>UPI / Bank Transfer</option><option>Cash / mutually agreed method</option></select></label><label>Special instructions<textarea className="field" value={customer.notes} onChange={e=>setCustomer(c=>({...c,notes:e.target.value}))}/></label><button className="btn" type="button" onClick={sendOrderToWhatsApp} style={{background:"#25a65a",width:"100%"}}>Send Order via WhatsApp</button><p className="muted" style={{fontSize:12,margin:"-4px 0 0"}}>WhatsApp will open with your order details. Please press Send in WhatsApp to share your order with us.</p><button className="btn secondary" type="submit" disabled={submitting} style={{opacity:submitting?0.65:1,cursor:submitting?"wait":"pointer"}}>{submitting?"Placing order…":"Place Order on Website"}</button></form></div></div>}
 </>;
}
