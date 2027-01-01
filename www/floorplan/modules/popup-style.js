// Shared look for compact popups (vacuum, climate).
export const BASE_STYLE = `
  button { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  /* Sent, the device has not confirmed yet. */
  .wait { animation: wait 1.1s ease-in-out .5s infinite alternate; }
  @keyframes wait { to { opacity:.45; } }
  @media (prefers-reduced-motion: reduce) { .wait { animation:none; } }
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .head { display:flex; align-items:center; gap:10px; margin-right:36px; }
  .head h2 { flex:1; margin:0; font-size:1rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sub { font-size:.8rem; opacity:.65; font-weight:400; }
  .label { font-size:.72rem; text-transform:uppercase; letter-spacing:.08em; opacity:.6; margin:14px 0 6px; }
  .btns { display:grid; grid-template-columns: repeat(auto-fit, minmax(68px, 1fr)); gap:8px; }
  .btns button, .chips button { font:inherit; color:inherit; border:0; cursor:pointer; border-radius:12px;
         background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 7%, transparent); padding:10px 4px 8px; display:flex; flex-direction:column; align-items:center;
         gap:4px; font-size:.75rem; }
  .btns button:hover, .chips button:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 12%, transparent); }
  .btns button.primary { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chips button { flex-direction:row; min-height:36px; box-sizing:border-box; padding:6px 13px; border-radius:16px; font-size:.8rem; }
  .power { width:48px; height:28px; border-radius:14px; border:0; cursor:pointer; position:relative; flex:none;
           background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 15%, transparent); transition: background .2s; padding:0; }
  .power::after { content:''; position:absolute; top:3px; left:3px; width:22px; height:22px; border-radius:50%;
                  background:#fff; transition: transform .2s; }
  .power::before { content:''; position:absolute; inset:-8px -4px; } /* easier to hit */
  .btns button:disabled, .chips button:disabled, .power:disabled, .set button:disabled { opacity:.4; cursor:default; }
  .btns button.sent, .chips button.sent { opacity:1; }
  input[type=range] { height:40px; }
  .power.on { background: var(--accent, var(--primary-color, #4fa3ff)); }
  .power.on::after { transform: translateX(20px); }
  .chips button.on { background: var(--accent, var(--primary-color, #4fa3ff)); color:var(--home-on-accent, #fff); }
`;
