'use client';
import {useState,useRef,useEffect} from 'react';
import {createClient} from '@supabase/supabase-js';
import {SITE,parseRecoveryFragment,passwordValid,verifyRecovery} from '../lib/recovery.mjs';
const URL=process.env.NEXT_PUBLIC_SUPABASE_URL,KEY=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const names={gemini:'Google Gemini',anthropic:'Anthropic Claude',xai:'xAI Grok',openai:'OpenAI'};
const companies={
 AAPL:'Apple', AMZN:'Amazon', GOOG:'Alphabet', META:'Meta Platforms',
 MSFT:'Microsoft', NVDA:'NVIDIA', TSLA:'Tesla', 'RY.TO':'Royal Bank of Canada',
 'SHOP.TO':'Shopify', 'TD.TO':'Toronto-Dominion Bank',
};
const tickerPattern=/^[A-Z0-9][A-Z0-9.\-]{0,14}$/;

export default function Page(){
 const ref=useRef(null),secret=useRef(null),fragment=useRef(null),initialized=useRef(false);
 const client=()=>ref.current??(ref.current=createClient(URL,KEY,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false,flowType:'implicit'}}));
 const [mode,setMode]=useState('signin'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[recoveryUser,setRecoveryUser]=useState(null),[code,setCode]=useState(''),[user,setUser]=useState(null),[name,setName]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[provider,setProvider]=useState('gemini'),[models,setModels]=useState([]),[model,setModel]=useState(''),[result,setResult]=useState(''),[showProviderSetup,setShowProviderSetup]=useState(false);
 const [view,setView]=useState('dashboard');
 const [tickerQuery,setTickerQuery]=useState('');
 const [watchlist,setWatchlist]=useState([]);
 const [watchlistNotice,setWatchlistNotice]=useState('');
 const watchlistKey=user&&'equitylens:watchlist:'+user.id;
 const query=tickerQuery.trim().toUpperCase();
 const matches=query?Object.entries(companies).filter(([ticker,company])=>
  ticker.includes(query)||company.toUpperCase().includes(query)
 ):[];

 useEffect(()=>{
  if(!watchlistKey)return;
  try{
   const saved=JSON.parse(localStorage.getItem(watchlistKey)??'[]');
   setWatchlist(Array.isArray(saved)?saved.filter(ticker=>typeof ticker==='string'&&tickerPattern.test(ticker)):[]);
  }catch{setWatchlistNotice('Your saved watchlist could not be loaded.');}
 },[watchlistKey]);

 function updateWatchlist(next){
  try{
   localStorage.setItem(watchlistKey,JSON.stringify(next));
   setWatchlist(next);
   setWatchlistNotice('');
  }catch{setWatchlistNotice('Could not save your watchlist in this browser.');}
 }

 function addTicker(ticker){
  if(!tickerPattern.test(ticker)||watchlist.includes(ticker))return;
  updateWatchlist([...watchlist,ticker]);
 }

 function openDashboard(){
  clear();
  setShowProviderSetup(false);
  setView('dashboard');
 }

 useEffect(()=>{if(initialized.current)return;initialized.current=true;const f=parseRecoveryFragment(window.location.hash);
 const raw=new URLSearchParams(window.location.hash.slice(1));const query=new URLSearchParams(window.location.search);
 if(window.location.hash||window.location.search)window.history.replaceState(null,'',window.location.pathname);
 if(f.kind==='session'||f.kind==='hash'){fragment.current=f;setMode('verifylink');}
 else if(f.kind==='error'||query.has('error')||query.has('error_code')){setMode('forgot');setNotice('This link is invalid or expired. Request a fresh password reset email.');}
 else if(raw.get('type')==='signup')setNotice('If your email confirmation succeeded, you can now sign in.');
 },[]);
 function switchMode(next){fragment.current=null;setPassword('');setConfirm('');setCode('');setNotice('');setMode(next);}
 async function profile(u){const r=await client().from('profiles').select('display_name').eq('id',u.id).single();if(r.error){setNotice('Signed in; profile could not be loaded.');return;}setName(r.data.display_name??'');}
 async function submit(e){e.preventDefault();setBusy(true);setNotice('');try{const c=client();const r=mode==='signin'?await c.auth.signInWithPassword({email:email.trim(),password}):await c.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:SITE}});if(r.error){if(r.error.code==='email_not_confirmed'){setNotice('Your email is not confirmed. Use Resend verification email below.');return;}if(r.error.code==='over_email_send_rate_limit'){setNotice('Email sending limit reached. Try again when Supabase permits another email.');return;}throw r.error;}if(r.data.session){const u=await c.auth.getUser();if(u.error||!u.data.user)throw Error();setUser(u.data.user);await profile(u.data.user);}else{setNotice('Check your inbox for confirmation, then sign in.');setMode('signin');}}catch{setNotice('Authentication failed. Check your email and password or use Forgot password.');}finally{setPassword('');setBusy(false);}}
 async function sendEmail(e){e.preventDefault();setBusy(true);setNotice('');try{const c=client();const address=email.trim();const r=mode==='resend'?await c.auth.resend({type:'signup',email:address,options:{emailRedirectTo:SITE}}):await c.auth.resetPasswordForEmail(address,{redirectTo:SITE});if(r.error){setNotice(r.error.code==='over_email_send_rate_limit'?'Email sending limit reached. Please try again later.':'Email request could not be completed. Check the address and try again later.');return;}setNotice(mode==='resend'?'If eligible, a new confirmation email has been sent. Use the newest email.':'If this account is eligible, a password reset email has been sent. Use the newest email.');if(mode==='forgot')setMode('sent');}catch{setNotice('Email request unavailable. Try again later.');}finally{setBusy(false);}}
 async function confirmLink(){setBusy(true);setNotice('');try{const f=fragment.current;fragment.current=null;const u=await verifyRecovery(client().auth,f??{kind:'none'});setRecoveryUser(u);setMode('reset');}catch{setMode('forgot');setNotice('Recovery link expired or invalid. Request a fresh email.');}finally{setBusy(false);}}
 async function verifyCode(e){e.preventDefault();setBusy(true);setNotice('');try{const c=client();const r=await c.auth.verifyOtp({email:email.trim(),token:code.trim(),type:'recovery'});if(r.error||!r.data.session)throw Error();const u=await c.auth.getUser();if(u.error||!u.data.user?.email)throw Error();setRecoveryUser(u.data.user);setMode('reset');}catch{setNotice('Incorrect or expired recovery code. Request a new email.');}finally{setCode('');setBusy(false);}}
 async function reset(e){e.preventDefault();if(!passwordValid(password,confirm)){setNotice('Use at least 12 characters and enter matching passwords.');return;}setBusy(true);setNotice('');try{const c=client();const u=await c.auth.getUser();if(u.error||u.data.user?.id!==recoveryUser?.id)throw Error();const r=await c.auth.updateUser({password});if(r.error){setNotice('Password update failed. Choose a different strong password or request a new recovery link.');return;}try{await c.auth.signOut({scope:'global'});}catch{}ref.current=null;setEmail(recoveryUser.email);setRecoveryUser(null);setMode('signin');setNotice('Password updated. Sign in with your new password.');}catch{setNotice('Recovery session is no longer valid. Request a new link.');}finally{setPassword('');setConfirm('');setBusy(false);}}
 async function cancelRecovery(){setBusy(true);try{await client().auth.signOut({scope:'local'});}catch{}finally{fragment.current=null;ref.current=null;setRecoveryUser(null);switchMode('signin');setBusy(false);}}
 async function save(e){e.preventDefault();setBusy(true);try{const c=client();const u=await c.auth.getUser();if(u.error||!u.data.user)throw Error();const r=await c.from('profiles').update({display_name:name.trim()}).eq('id',u.data.user.id).select('display_name').single();if(r.error)throw Error();setNotice('Profile saved.');}catch{setNotice('Profile update failed.');}finally{setBusy(false);}}
 function clear(){if(secret.current)secret.current.value='';setModels([]);setModel('');setResult('');}
 async function signout(){setBusy(true);try{await client().auth.signOut();}catch{}finally{openDashboard();setWatchlist([]);setTickerQuery('');setWatchlistNotice('');ref.current=null;setUser(null);setName('');switchMode('signin');setNotice('Signed out locally.');setBusy(false);}}
 async function connect(e,action){e.preventDefault();if(busy)return;let apiKey=secret.current?.value.trim();if(!apiKey){setResult('Enter your provider API key.');secret.current?.focus();return;}setBusy(true);setResult('');if(action==='models'){setModels([]);setModel('');}try{const {data,error}=await client().auth.getSession();if(error||!data.session)throw Error('Sign in again.');const r=await fetch('/api/providers',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+data.session.access_token},body:JSON.stringify({provider,apiKey,action,model,consent:action==='test'}),cache:'no-store'});apiKey='';const d=await r.json();if(!r.ok)throw Error(d.error||'Connection failed.');if(action==='models'){setModels(d.models??[]);setModel(d.models?.[0]??'');setResult('API key accepted. '+(d.models?.length??0)+' models found.');}else setResult('Text generation test succeeded.');}catch(e){setResult(e.message||'Connection failed.');}finally{apiKey='';setBusy(false);}}
 const emailField=<label>Email<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>;
 return <main><header><a className="brand" href="/">EQUITY<span>LENS</span></a><span className="badge">BYOK ALPHA · ACCOUNT RECOVERY</span>{user&&<button className="secondary" disabled={busy} onClick={signout}>Sign out</button>}</header>{!user&&<p className="notice">Development release. Live financial research is not enabled. Use dedicated limited-budget provider keys only.</p>}{(!URL||!KEY)&&<p role="alert">Configure Supabase in .env.local before signing in.</p>}{!user?<section className="hero"><div><p className="eyebrow">INDEPENDENT THINKING. BETTER RESEARCH.</p><h1>Research with the AI you choose.</h1><p>Your EquityLens account gives you access to your research workspace.</p></div><article className="panel">
 {['signin','signup'].includes(mode)&&<><h2>{mode==='signin'?'Welcome back':'Create account'}</h2><form onSubmit={submit}>{emailField}<label>Password<input type="password" required minLength={8} autoComplete={mode==='signin'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={busy||!URL||!KEY}>{mode==='signin'?'Sign in':'Register'}</button></form><button className="text" disabled={busy} onClick={()=>switchMode(mode==='signin'?'signup':'signin')}>{mode==='signin'?'New here? Register':'Already registered? Sign in'}</button><div><button className="text" disabled={busy} onClick={()=>switchMode('forgot')}>Forgot password?</button></div><div><button className="text" disabled={busy} onClick={()=>switchMode('resend')}>Resend verification email</button></div></>}
 {['forgot','resend'].includes(mode)&&<><h2>{mode==='forgot'?'Reset your password':'Resend verification email'}</h2><p>{mode==='forgot'?'Enter the email address you registered with.':'Enter the email address of your unconfirmed account.'}</p><form onSubmit={sendEmail}>{emailField}<button disabled={busy||!URL||!KEY}>{busy?'Sending…':mode==='forgot'?'Send password reset email':'Send verification email'}</button></form><button className="text" disabled={busy} onClick={()=>switchMode('signin')}>Back to sign in</button>{mode==='forgot'&&<div><button className="text" onClick={()=>switchMode('code')} disabled={busy}>I have a recovery code</button></div>}</>}
 {mode==='sent'&&<><h2>Check your inbox</h2><p>Follow the reset link in your newest email. If the email includes a recovery code, use the code option below.</p><button className="text" onClick={()=>switchMode('code')}>Enter recovery code</button><div><button className="text" onClick={()=>switchMode('signin')}>Back to sign in</button></div></>}
 {mode==='code'&&<><h2>Enter recovery code</h2><form onSubmit={verifyCode}>{emailField}<label>Recovery code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} value={code} onChange={e=>setCode(e.target.value)}/></label><button disabled={busy}>Verify recovery code</button></form><button className="text" disabled={busy} onClick={()=>switchMode('forgot')}>Request another email</button></>}
 {mode==='verifylink'&&<><h2>Continue password recovery</h2><p>Only continue if you personally requested this reset email.</p><button disabled={busy} onClick={confirmLink}>Verify recovery link</button><div><button className="text" onClick={cancelRecovery} disabled={busy}>Cancel</button></div></>}
 {mode==='reset'&&<><h2>Choose a new password</h2><p>Resetting password for <strong>{recoveryUser?.email}</strong>. Cancel if this is not your account.</p><form onSubmit={reset}><label>New password<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm new password<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button disabled={busy||!passwordValid(password,confirm)}>Update password</button></form><button className="text" disabled={busy} onClick={cancelRecovery}>Cancel</button></>}
 {notice&&<p role="status">{notice}</p>}</article></section>:<section>
 <nav className="workspace-nav" aria-label="Workspace">
  <button type="button" className="secondary" aria-current={view==='dashboard'?'page':undefined} disabled={busy} onClick={openDashboard}>Dashboard</button>
  <button type="button" className="secondary" aria-current={view==='settings'?'page':undefined} disabled={busy} onClick={()=>setView('settings')}>Settings</button>
 </nav>
 {view==='dashboard'?<>
  <h1>Dashboard</h1>
  <p>Track the companies you want to research.</p>
  <div className="grid">
   <section className="panel">
    <h2>Find a company</h2>
    <form onSubmit={e=>{e.preventDefault();if(matches.length===1)addTicker(matches[0][0]);else if(matches.length===0)addTicker(query);}}>
     <label>Ticker or company name<input type="search" maxLength={80} value={tickerQuery} onChange={e=>setTickerQuery(e.target.value)} placeholder="Try NVDA or Shopify"/></label>
     {query&&matches.length===0&&<p>{tickerPattern.test(query)?'No match in the built-in directory. You can add this ticker directly.':'No match in the built-in directory. Try entering a ticker symbol.'}</p>}
     {query&&matches.length===0&&tickerPattern.test(query)&&<button disabled={watchlist.includes(query)}>Add {query}</button>}
    </form>
    {matches.length>0&&<ul className="ticker-list">{matches.map(([ticker,company])=><li key={ticker}>
     <span><strong>{ticker}</strong><small>{company}</small></span>
     <button className="secondary" type="button" disabled={watchlist.includes(ticker)} onClick={()=>addTicker(ticker)}>{watchlist.includes(ticker)?'Added':'Add '+ticker}</button>
    </li>)}</ul>}
   </section>
   <section className="panel">
    <h2>Watchlist</h2>
    <p>Saved in this browser. Live prices are unavailable in this alpha.</p>
    {watchlist.length===0?<p>Add a ticker to start your watchlist.</p>:<ul className="ticker-list">{watchlist.map(ticker=><li key={ticker}>
     <span><strong>{ticker}</strong>{Object.hasOwn(companies,ticker)&&<small>{companies[ticker]}</small>}</span>
     <button className="secondary" type="button" aria-label={'Remove '+ticker} onClick={()=>updateWatchlist(watchlist.filter(item=>item!==ticker))}>Remove</button>
    </li>)}</ul>}
    <div role="status">{watchlistNotice}</div>
   </section>
  </div>
 </>:<>
 <h1>Settings</h1>
 <p>Signed in as {user.email}</p>
 <div className="grid">
  <article className="panel">
   <h2>AI provider</h2>
   <button className="secondary" type="button" disabled={busy} aria-expanded={showProviderSetup} aria-controls={showProviderSetup?'provider-setup':undefined} onClick={()=>{
    if(showProviderSetup)clear();
    setShowProviderSetup(!showProviderSetup);
   }}>{showProviderSetup?'Close provider setup':'Set up an AI provider (optional)'}</button>
   {showProviderSetup&&<div className="test" id="provider-setup">
    <h3>AI provider setup</h3>
    <p>Your key stays in this form until you close setup, switch providers, or leave the page.</p>
    <form onSubmit={e=>connect(e,'models')}>
     <label>Provider<select disabled={busy} value={provider} onChange={e=>{setProvider(e.target.value);clear();}}>{Object.entries(names).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
     <label>API key<input ref={secret} type="password" required disabled={busy} autoComplete="off" spellCheck={false} maxLength={512}/></label>
     <button disabled={busy}>{busy?'Contacting provider…':'Check key and load models'}</button>
    </form>
    {models.length>0&&<div className="test">
     <label>Model<select disabled={busy} value={model} onChange={e=>setModel(e.target.value)}>{models.map(m=><option key={m}>{m}</option>)}</select></label>
     <p id="generation-cost">Running a generation test may incur provider charges.</p>
     <button type="button" aria-describedby="generation-cost" disabled={busy||!model} onClick={e=>connect(e,'test')}>Run generation test</button>
    </div>}
    {result&&<p role="status">{result}</p>}
   </div>}
  </article>
  <aside className="panel">
   <h2>Your profile</h2>
   <form onSubmit={save}><label>Display name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><button disabled={busy}>Save profile</button></form>
   {notice&&<p role="status">{notice}</p>}
  </aside>
 </div>
 </>}
 </section>}<footer>EquityLens · Alpha testing · Research and education only.</footer></main>;
}
