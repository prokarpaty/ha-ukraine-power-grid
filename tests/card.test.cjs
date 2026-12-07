const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
test('card and editor register and layout sizes differ',()=>{
 const registry=new Map();
 const ctx={HTMLElement:class{},window:{},customElements:{define:(k,v)=>registry.set(k,v),get:k=>registry.get(k)},document:{createElement:tag=>({tag})}};
 vm.runInNewContext(fs.readFileSync('www/ukraine-grid-card.js','utf8'),ctx);
 const Card=registry.get('ukraine-grid-card');
 assert.ok(registry.has('ukraine-grid-card-editor'));
 assert.equal(Card.getConfigElement().tag,'ukraine-grid-card-editor');
 const card=new Card();card.config={layout:'compact'};assert.equal(card.getCardSize(),3);
 card.config={layout:'expanded'};assert.equal(card.getCardSize(),5);
});
