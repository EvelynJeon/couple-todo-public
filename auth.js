import {el} from './shared.js';
import {config,connect,request} from './storage.js';

function loadScript(src, publishableKey, proxyUrl) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    if (publishableKey) script.dataset.clerkPublishableKey = publishableKey;
    if (proxyUrl) script.dataset.clerkProxyUrl = proxyUrl;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load Clerk. Refresh the page to try again.'));
    document.head.append(script);
  });
}

async function loadClerk() {
  const {publishableKey, proxyUrl} = await config();
  const domain = atob(publishableKey.split('_')[2] || '').replace(/\$$/, '');
  if (!/^[a-z\d-]+(?:\.[a-z\d-]+)+$/i.test(domain)) throw new Error('Clerk is not configured correctly.');
  const cdn = (proxyUrl || 'https://' + domain) + '/npm/';
  await loadScript(cdn + '@clerk/ui@1/dist/ui.browser.js');
  await loadScript(cdn + '@clerk/clerk-js@6/dist/clerk.browser.js', publishableKey, proxyUrl);
  await window.Clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});
  return window.Clerk;
}

function message(id, text = '') {
  const status = el(id);
  status.textContent = text;
  status.hidden = !text;
}

function renderInvite(space) {
  el('inviteCode').value = space.invite || '';
  el('inviteControls').hidden = !space.invite;
  el('renewInvite').hidden = space.seat !== 0 || space.paired || Boolean(space.invite);
  el('inviteHint').textContent = space.paired
    ? 'Two people are connected. Changes across all tabs are shared.'
    : space.invite
      ? 'Send this code to your partner. They can enter it after signing in. The code expires after 24 hours.'
      : 'Your invitation expired. Generate a new code for your partner.';
}

export async function mountAccess(onBoard) {
  try {
    const clerk = await loadClerk();
    const user = clerk.user?.id;
    clerk.addListener(({user:activeUser}) => {
      if (activeUser?.id !== user) location.reload();
    });
    if (!user) {
      message('accessStatus');
      el('clerkSignIn').hidden = false;
      const options = {routing:'hash', fallbackRedirectUrl:'/'};
      if (new URLSearchParams(location.search).get('auth') === 'sign-up') {
        clerk.mountSignUp(el('clerkSignIn'), {...options, signInUrl:'/'});
      } else {
        clerk.mountSignIn(el('clerkSignIn'), {...options, signUpUrl:'/?auth=sign-up'});
      }
      return;
    }

    let firstSpace = true;
    connect(() => clerk.session?.getToken(), (snapshot, changed) => {
      const {space} = snapshot;
      el('accessGate').hidden = Boolean(space);
      el('app').hidden = !space;
      el('pairSetup').hidden = Boolean(space);
      message('accessStatus');
      if (space) {
        renderInvite(space);
        onBoard(snapshot, changed);
        if (firstSpace && !space.paired) el('inviteDialog').showModal();
        firstSpace = false;
      }
    });

    const signOut = () => clerk.signOut({redirectUrl:location.origin + '/'});
    el('signOut').onclick = el('setupSignOut').onclick = signOut;
    el('shareSpace').onclick = () => {
      message('inviteStatus');
      el('inviteDialog').showModal();
    };
    el('copyInvite').onclick = async () => {
      try {
        await navigator.clipboard.writeText(el('inviteCode').value);
        message('inviteStatus', 'Code copied.');
      } catch {
        el('inviteCode').select();
        message('inviteStatus', 'Select and copy the invitation code.');
      }
    };
    el('renewInvite').onclick = async () => {
      el('renewInvite').disabled = true;
      try {
        await request('invite');
        message('inviteStatus');
      } catch (error) {
        message('inviteStatus', error.message);
      } finally {
        el('renewInvite').disabled = false;
      }
    };

    async function pair(action, code) {
      const controls = el('pairSetup').querySelectorAll('input, button');
      for (const control of controls) control.disabled = true;
      message('accessStatus', action === 'join' ? 'Joining space…' : 'Creating space…');
      try {
        await request(action, {code});
      } catch (error) {
        message('accessStatus', error.message);
      } finally {
        for (const control of controls) control.disabled = false;
      }
    }
    el('createSpace').onclick = () => pair('create');
    el('joinSpace').onsubmit = event => {
      event.preventDefault();
      pair('join', el('joinCode').value);
    };

    let refreshing = false;
    async function refresh() {
      if (refreshing || document.hidden) return;
      refreshing = true;
      try {
        await request('state');
        message('boardConnection');
      } catch (error) {
        message(el('app').hidden ? 'accessStatus' : 'boardConnection', error.message);
      } finally {
        refreshing = false;
      }
    }
    await refresh();
    setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
  } catch (error) {
    message('accessStatus', error.message || 'Could not start sign-in. Refresh the page to try again.');
  }
}
