// Board state shared by the feature modules.
export const app = {
  data: {me:0, items:[]},
  sync: undefined
};

export function partnerName() {
  return 'Partner';
}

export const name = who => who === 2 ? 'Both of us' : who === app.data.me ? 'Me' : partnerName();
