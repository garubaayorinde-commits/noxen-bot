const express = require('express');
const app = express();
app.get('/', (req, res) => res.send('NOXEN TG BOT is running'));
app.listen(process.env.PORT || 3000);

const token = process.env.BOT_TOKEN;
let offset = 0;
const players = {}, battles = {};
const monsters = [
  { name:'Goblin', hp:40, atk:8, exp:15, gold:20 },
  { name:'Wolf', hp:55, atk:11, exp:20, gold:25 },
  { name:'Skeleton', hp:70, atk:13, exp:28, gold:35 },
  { name:'Stone Golem', hp:110, atk:16, exp:45, gold:60 }
];  if (!text) return;

  if (text === '/start') {
    return send(chatId,
`⚔️ Welcome to Hunter Arena, ${u.name}!

Class: ${u.class}
Level: ${u.level}
Gold: ${u.gold}

Commands:
/hunt - Fight monster
/profile - View stats
/class - Change class
/heal - Heal for 20 Gold`);
  }

  if (text === '/hunt') {
    const m = monsters[Math.floor(Math.random() * monsters.length)];
    battles[chatId] = { ...m };
    return send(chatId, battleText(u, battles[chatId]), battleButtons());
  }

  if (text === '/profile') {
    return send(chatId,
`👤 ${u.name}
Class: ${u.class}
Level: ${u.level}
XP: ${u.xp}/${u.level * 100}
HP: ${u.hp}/${u.maxHp}
ATK: ${u.atk}
Gold: ${u.gold}`);
  }

  if (text === '/class') {
    return send(chatId, 'Choose your class:', classButtons());
  }

  if (text === '/heal') {
    if (u.gold < 20) return send(chatId, '[SYSTEM] Need 20 Gold to heal.');
    u.gold -= 20;
    u.hp = u.maxHp;
    save();
    return send(chatId, '❤️ Fully healed!');
  }
}

async function poll() {
  while (true) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${TOKEN}/getUpdates?timeout=30&offset=${offset}`);
      const data = await res.json();
      for (const update of data.result || []) {
        offset = update.update_id + 1;
        handle(update).catch(console.error);
      }
    } catch (e) {
      console.error(e);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

console.log('Telegram bot started');
poll();
const weapons = [
  { name:'Fists', dmg:0, price:0 },
  { name:'Wooden Sword', dmg:5, price:50 },
  { name:'Iron Sword', dmg:12, price:150 },
  { name:'Steel Blade', dmg:22, price:350 },
  { name:'Shadow Katana', dmg:40, price:800 }
];
// [name, multiplier, effect] effects: heal lifesteal stun crit poison shield buff
const classes = {
  warrior:{ name:'Warrior', hp:30, atk:5, crit:0.15, skills:[['Heavy Slash',1.2,''],['Shield Bash',1,'stun'],['War Cry',0.6,'buff'],['Whirlwind',1.7,''],['Blade Storm',2.4,'']] },
  mage:{ name:'Mage', hp:-10, atk:0, crit:0.15, skills:[['Fireball',1.8,'poison'],['Ice Shard',1.4,'stun'],['Mana Shield',0.6,'shield'],['Lightning',1.9,'crit'],['Meteor',3,'poison']] },
  assassin:{ name:'Assassin', hp:0, atk:3, crit:0.35, skills:[['Shadow Strike',1.3,'crit'],['Poison Blade',1.2,'poison'],['Vanish',0.6,'shield'],['Backstab',1.9,'crit'],['Death Mark',2.7,'crit']] },
  paladin:{ name:'Paladin', hp:20, atk:2, crit:0.1, skills:[['Holy Smite',1.2,'heal'],['Divine Shield',0.6,'shield'],['Blessing',0.6,'buff'],['Crusader Strike',1.7,'heal'],['Judgement',2.4,'heal']] },
  necromancer:{ name:'Necromancer', hp:-5, atk:1, crit:0.15, skills:[['Soul Drain',1.4,'lifesteal'],['Bone Spear',1.6,''],['Curse',1,'poison'],['Death Coil',1.8,'lifesteal'],['Army of Dead',2.8,'lifesteal']] },
  archer:{ name:'Archer', hp:0, atk:4, crit:0.25, skills:[['Piercing Arrow',1.4,''],['Triple Shot',1.7,'crit'],['Focus',0.6,'buff'],['Explosive Arrow',1.8,'poison'],['Rain of Arrows',2.8,'']] },
  berserker:{ name:'Berserker', hp:15, atk:6, crit:0.2, skills:[['Rage Blow',1.3,''],['Blood Swing',1.6,'lifesteal'],['Frenzy',0.6,'buff'],['Crushing Blow',1.9,'stun'],['Rampage',2.9,'']] },
  monk:{ name:'Monk', hp:10, atk:3, crit:0.2, skills:[['Palm Strike',1.3,''],['Dragon Kick',1.6,'stun'],['Inner Peace',0.6,'heal'],['Tiger Claw',1.8,'crit'],['Thousand Fists',2.7,'crit']] }
};
const skillCd = [0,2,2,3,4]; // cooldown per skill slot

function getPlayer(from){
  if(!players[from.id]) players[from.id]={name:from.first_name,level:1,exp:0,gold:100,hp:100,maxHp:100,potions:3,weapon:0,class:null,lastDaily:0};
  return players[from.id];
}
async function api(method,body){
  const r=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return r.json();
}
const send=(chat_id,text,extra={})=>api('sendMessage',{chat_id,text,...extra});

function battleButtons(p,b){
  const s=classes[p.class].skills;
  const btn=i=>({text:b.cd[i]>0?`${s[i][0]} (${b.cd[i]})`:(i===4?`🌟 ${s[i][0]}`:`🔥 ${s[i][0]}`),callback_data:'skill'+i});
  return {reply_markup:{inline_keyboard:[
    [{text:'⚔️ Attack',callback_data:'attack'}],
    [btn(0),btn(1)],
    [btn(2),btn(3)],
    [btn(4)],
    [{text:'🧪 Potion',callback_data:'potion'},{text:'🏃 Run',callback_data:'run'}]
  ]}};
}
const shopButtons={reply_markup:{inline_keyboard:[
  [{text:'🧪 Buy Potion - 20 Gold',callback_data:'buy_potion'}],
  [{text:'🗡️ Buy Next Weapon',callback_data:'buy_weapon'}]
]}};
const classButtons={reply_markup:{inline_keyboard:[
  [{text:'🛡️ Warrior',callback_data:'class_warrior'},{text:'🔮 Mage',callback_data:'class_mage'}],
  [{text:'🗡️ Assassin',callback_data:'class_assassin'},{text:'✨ Paladin',callback_data:'class_paladin'}],
  [{text:'💀 Necromancer',callback_data:'class_necromancer'},{text:'🏹 Archer',callback_data:'class_archer'}],
  [{text:'🔥 Berserker',callback_data:'class_berserker'},{text:'🥋 Monk',callback_data:'class_monk'}]
]}};

function battleText(p,b,log){
  let status='';
  if(b.poison>0) status+=`\n☠️ Enemy poisoned: ${b.poison} turn(s)`;
  if(b.shield) status+='\n🛡️ Shield active';
  if(b.buff) status+='\n⬆️ Damage buff active';
  return `[ENEMY ENCOUNTER]\n${b.name} Lv.${b.level}\nEnemy HP: ${Math.max(b.hp,0)}/${b.maxHp}\n\nYour HP: ${Math.max(p.hp,0)}/${p.maxHp}\nClass: ${classes[p.class].name}\nWeapon: ${weapons[p.weapon].name}\nPotions: ${p.potions}${status}\n\n${log}`;
}
function shopText(p){
  const next=weapons[p.weapon+1];
  return `[SHOP]\nGold: ${p.gold}\nPotions: ${p.potions}\nWeapon: ${weapons[p.weapon].name} (+${weapons[p.weapon].dmg} DMG)\n\nNext Weapon: ${next?`${next.name} (+${next.dmg} DMG) - ${next.price} Gold`:'MAX'}`;
}

async function poll(){
  try{
    const res=await fetch(`https://api.telegram.org/bot${token}/getUpdates?timeout=30&offset=${offset}`);
    const data=await res.json();
    for(const u of data.result||[]){
      offset=u.update_id+1;

      if(u.callback_query){
        const q=u.callback_query, p=getPlayer(q.from);
        await api('answerCallbackQuery',{callback_query_id:q.id});

        if(q.data.startsWith('class_')){
          const chosen=q.data.replace('class_','');
          if(p.class && p.gold<100){
            await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:'[SYSTEM] Changing class costs 100 Gold. Not enough Gold.'});
            continue;
          }
          if(p.class) p.gold-=100;
          const oldBonus=p.class?classes[p.class].hp:0;
          p.class=chosen;
          p.maxHp=p.maxHp-oldBonus+classes[chosen].hp;
          p.hp=p.maxHp;
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:`[SYSTEM] Class selected: ${classes[chosen].name}\n5 skills unlocked. Send /skills\nHP: ${p.hp}/${p.maxHp}`});
          continue;
        }

        if(q.data==='buy_potion'||q.data==='buy_weapon'){
          let msg='';
          if(q.data==='buy_potion'){
            if(p.gold<20) msg='[SYSTEM] Not enough Gold.';
            else {p.gold-=20;p.potions++;msg='[SYSTEM] Bought 1 Potion.';}
          } else {
            const next=weapons[p.weapon+1];
            if(!next) msg='[SYSTEM] Weapon already MAX.';
            else if(p.gold<next.price) msg=`
[SYSTEM] Need ${next.price} Gold.`;
    } else {
      u.gold -= next.price;
      u.class = next.name;
      u.maxHp = next.hp;
      u.hp = next.hp;
      u.atk = next.atk;
      save();
      msg = `✅ You are now ${next.name}!`;
    }
    return edit(chatId, messageId, msg, classButtons());
  }
}