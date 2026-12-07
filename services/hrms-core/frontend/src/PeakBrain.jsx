import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Bot, Building2, CheckCircle2, ChevronDown, FileSpreadsheet, Landmark,
  MapPin, MessageSquare, Paperclip, Send, ShieldCheck, Sparkles, UserRound, WandSparkles,
} from 'lucide-react';

export const starterConversations = [
  { id: 'payroll-nov', title: 'Run payroll · November', scope: 'all', outlet: 'all', route: 'W13', updated: '18 min', messages: [{ role: 'user', text: 'Is November payroll ready to run?' }, { role: 'assistant', text: 'Almost. Attendance and monthly inputs are ready across all three entities. Fourteen missed punches still need the HR rule, and one bank account exception is blocking the final run.' }] },
  { id: 'salary-import', title: 'Import salary sheet', scope: 'hvpl', outlet: 'all', route: 'W12', updated: 'Yesterday', messages: [{ role: 'user', text: 'Check the salary input sheet for Hotel Vivek.' }, { role: 'assistant', text: 'The Hotel Vivek sheet has 70 employees. Sixty-eight rows are ready; two advances need employee-code corrections.' }] },
  { id: 'missed-punches', title: 'Missed punches 16–20 Nov', scope: 'all', outlet: 'all', route: 'W10', updated: 'Yesterday', messages: [{ role: 'user', text: 'Who has missed punches from 16 to 20 November?' }, { role: 'assistant', text: 'Fourteen records are open: six in Hotel Vivek, five in Suresh Lakshan Hotels and three in Vivek Foods. Nine have a rostered shift and can be sent to the HOD for confirmation.' }] },
  { id: 'offer-kavya', title: 'Offer letter · Kavya Ramesh', scope: 'slh', outlet: 'hsl', route: 'W7', updated: '24 Nov', messages: [{ role: 'user', text: 'Prepare Kavya Ramesh’s offer letter.' }, { role: 'assistant', text: 'The bilingual draft is ready for Front Office Associate at Hotel Sri Lakshmi. The ₹15,200 monthly gross is within the G2 band.' }] },
  { id: 'fnf-senthil', title: 'F&F · Senthil Kumar M.', scope: 'slh', outlet: 'realm', route: 'W22', updated: '23 Nov', messages: [{ role: 'user', text: 'What is pending for Senthil’s full and final?' }, { role: 'assistant', text: 'Two clearance items remain: ID card return and POS access removal. Estimated net payable is ₹18,505 once both owners complete their tasks.' }] },
  { id: 'ot-kotagiri', title: 'OT by department, Kotagiri', scope: 'slh', outlet: 'realm', route: 'W20', updated: '20 Nov', messages: [{ role: 'user', text: 'Show overtime by department for Kotagiri.' }, { role: 'assistant', text: 'F&B Service is highest at 108 hours, followed by Kitchen at 65 and Security at 49. Total estimated OT cost is ₹51,120.' }] },
];

const scopes = [
  { value: 'all', label: 'All three entities', icon: Building2 },
  { value: 'slh', label: 'Suresh Lakshan Hotels', icon: Landmark },
  { value: 'hvpl', label: 'Hotel Vivek Pvt Ltd', icon: Landmark },
  { value: 'vfp', label: 'Vivek Foods Pvt Ltd', icon: Landmark },
];

const outlets = {
  all: [{ value: 'all', label: 'Every outlet' }],
  slh: [{ value: 'all', label: 'All SLH outlets' }, { value: 'hsl', label: 'Hotel Sri Lakshmi' }, { value: 'realm', label: 'The Realm Coonoor' }, { value: 'yaal', label: 'Yaal Catering' }],
  hvpl: [{ value: 'all', label: 'All HVPL outlets' }, { value: 'vivek', label: 'Hotel Vivek' }, { value: 'hop', label: 'Hopscotch' }],
  vfp: [{ value: 'all', label: 'All Vivek Foods outlets' }, { value: 'cpu', label: 'Central Production Unit' }],
};

const suggestions = ['Who is absent today?', 'Is payroll ready?', 'Show expiring licences', 'Compare overtime by entity'];

function answerFor(question, scope, outlet) {
  const query = question.toLowerCase();
  const scopeName = scopes.find((item) => item.value === scope)?.label || 'the selected scope';
  const outletName = (outlets[scope] || outlets.all).find((item) => item.value === outlet)?.label;
  const context = outlet !== 'all' ? outletName : scopeName;
  if (query.includes('payroll')) return `Payroll for ${context} is 94% ready. Attendance and monthly inputs are complete; 14 missed punches and one bank detail need review before the run can be approved.`;
  if (query.includes('absent') || query.includes('attendance')) return `${context} has 178 of 220 employees present today. Eleven are on approved leave or absent, and 31 have a scheduled weekly off.`;
  if (query.includes('licence') || query.includes('registration') || query.includes('compliance')) return `One item needs attention in ${context}: the Hotel Sri Lakshmi FSSAI licence expires on 14 January 2027. The 60-day reminder is already assigned.`;
  if (query.includes('overtime') || query.includes(' ot ')) return `For ${context}, F&B Service has the most overtime at 108 hours. Kitchen follows with 65 hours and Security with 49 hours.`;
  if (query.includes('join')) return `Kavya Ramesh and Arjun Nair join on Monday. Kavya’s documents are 2 of 4 complete; Arjun’s offer is awaiting e-signature.`;
  return `I checked ${context}. The main priorities are 14 missed punches, two Monday joiners, one F&F due Thursday and the November payroll due on 26 November. Ask me to open any workflow or narrow this to an employee.`;
}

export function PeakBrainWorkspace({ conversation, onSave, onNavigate }) {
  const [scope, setScope] = useState(conversation?.scope || 'all');
  const [outlet, setOutlet] = useState(conversation?.outlet || 'all');
  const [messages, setMessages] = useState(conversation?.messages || []);
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    setScope(conversation?.scope || 'all');
    setOutlet(conversation?.outlet || 'all');
    setMessages(conversation?.messages || []);
    setInput('');
  }, [conversation?.id]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages]);
  const scopeInfo = scopes.find((item) => item.value === scope) || scopes[0];
  const availableOutlets = outlets[scope] || outlets.all;
  const contextLabel = outlet === 'all' ? scopeInfo.label : availableOutlets.find((item) => item.value === outlet)?.label;
  const title = conversation?.title || 'New conversation';

  const send = (text = input) => {
    const clean = text.trim();
    if (!clean) return;
    const nextMessages = [...messages, { role: 'user', text: clean }, { role: 'assistant', text: answerFor(clean, scope, outlet) }];
    setMessages(nextMessages);
    setInput('');
    const id = conversation?.id || `chat-${Date.now()}`;
    const generatedTitle = conversation?.title || clean.replace(/[?.!]+$/, '').slice(0, 38);
    onSave({ id, title: generatedTitle, scope, outlet, route: conversation?.route || null, updated: 'Just now', messages: nextMessages });
  };

  return <div className="brain-workspace">
    <header className="brain-head"><div className="brain-head__identity"><span><Sparkles size={19} /></span><div><p>Peak Brain</p><h1>{title}</h1></div></div><div className="brain-context"><label><Building2 size={14} /><select value={scope} onChange={(event) => { setScope(event.target.value); setOutlet('all'); }} aria-label="Entity context">{scopes.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select><ChevronDown size={13} /></label><label><MapPin size={14} /><select value={outlet} onChange={(event) => setOutlet(event.target.value)} aria-label="Outlet context">{availableOutlets.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select><ChevronDown size={13} /></label></div>{conversation?.route && <button className="brain-open-flow" onClick={() => onNavigate(conversation.route)}>Open workflow <ArrowRight size={14} /></button>}</header>
    <div className="brain-scope-note"><ShieldCheck size={14} /><span>Answers are limited to <strong>{contextLabel}</strong> and your Master administrator access.</span></div>
    <main className={`brain-thread ${messages.length ? '' : 'brain-thread--empty'}`}>{messages.length === 0 ? <div className="brain-welcome"><div className="brain-orb"><Bot size={28} /></div><p className="eyebrow">Entity-aware HR assistant</p><h2>What would you like to know?</h2><span>Ask across the group or narrow the context to one company or outlet. Peak Brain shows the scope behind every answer.</span><div className="brain-starters">{suggestions.map((suggestion) => <button key={suggestion} onClick={() => send(suggestion)}><WandSparkles size={15} />{suggestion}</button>)}</div></div> : <div className="brain-messages">{messages.map((message, index) => <article className={`brain-message brain-message--${message.role}`} key={`${message.role}-${index}`}><span>{message.role === 'assistant' ? <Sparkles size={15} /> : <UserRound size={15} />}</span><div>{message.role === 'assistant' && <header><strong>Peak Brain</strong><small>{contextLabel}</small></header>}<p>{message.text}</p>{message.role === 'assistant' && index === messages.length - 1 && <div className="brain-message__actions"><button><CheckCircle2 size={13} />Helpful</button><button onClick={() => onNavigate('W20')}><FileSpreadsheet size={13} />View source data</button></div>}</div></article>)}<div ref={bottomRef} /></div>}</main>
    <footer className="brain-composer"><form onSubmit={(event) => { event.preventDefault(); send(); }}><button type="button" aria-label="Attach file"><Paperclip size={17} /></button><textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } }} placeholder={`Ask about ${contextLabel}…`} aria-label="Message Peak Brain" rows="1" /><button className="brain-send" type="submit" disabled={!input.trim()} aria-label="Send message"><Send size={17} /></button></form><p>Peak Brain can make mistakes. Sensitive actions always require human approval.</p></footer>
  </div>;
}
