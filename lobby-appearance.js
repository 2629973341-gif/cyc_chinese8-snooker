// Presentation-only enhancements. Existing auth handlers and API requests are untouched.
"use strict";
const passwordInput=document.querySelector('#password');
const visibilityButton=document.querySelector('#togglePassword');
visibilityButton.addEventListener('click',()=>{
 const visible=passwordInput.type==='password';passwordInput.type=visible?'text':'password';
 visibilityButton.setAttribute('aria-pressed',String(visible));visibilityButton.setAttribute('aria-label',visible?'隐藏密码':'显示密码');
 visibilityButton.querySelector('[data-eye-slash]').style.display=visible?'none':'';
});
document.querySelectorAll('[data-auth]').forEach(button=>button.addEventListener('click',()=>{
 const register=button.dataset.auth==='register';
 document.querySelector('#authTitle').textContent=register?'创建你的账号':'欢迎回来';
 passwordInput.autocomplete=register?'new-password':'current-password';
 document.querySelectorAll('[data-auth]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
}));
