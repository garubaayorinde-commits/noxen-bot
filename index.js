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
];
const weapons = [
  { name:'Fists', dmg:0, price:0 },
  { name:'Wooden Sword', dmg:5, price:50 },
  { name:'Iron Sword', dmg:12, price:150 },
  { name:'Steel Blade', dmg:22, price:350 },
  { name:'Shadow Katana', dmg:40, price:800 }
];
const classes = {
  warrior:{ name:'Warrior', hp:30, atk:5, skill:1, crit:0.15, skillName:'Heavy Slash' },
  mage:{ name:'Mage', hp:-10, atk:0, skill:1.8, crit:0.15, skillName:'Fireball' },
  assassin:{ name:'Assassin', hp:0, atk:3, skill:1.2, crit:0.35, skillName:'Shadow Strike' },
  paladin:{ name:'Paladin', hp:20, atk:2, skill:1.1, crit:0.1, skillName:'Holy Smite' },
  necromancer:{ name:'Necromancer', hp:-5, atk:1, skill:1.4, crit:0.15, skillName:'Soul Drain' },
  archer:{ name:'Archer', hp:0, atk:4, skill:1.3, crit:0.25, skillName:'Piercing Arrow' },
  berserker:{ name:'Berserker', hp:15, atk:6, skill:1.2, crit:0.2, skillName:'Rage Blow' },
  monk:{ name:'Monk', hp:10, atk:3, skill:1.2, crit:0.2, skillName:'Palm Strike' }
};

function getPlayer(from){
  if(!players[from.id]) players[from.id]={name:from.first_name,level:1,exp:0,gold:100,hp:100,maxHp:100,potions:3,weapon:0,class:null,lastDaily:0};
  return players[from.id];
}
async function api(method,body){
  const r=await fetch(`https://api.telegram.org/bot${token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return r.json();
}
const send=(chat_id,text,extra={})=>api('sendMessage',{chat_id,text,...extra});
const battleButtons={reply_markup:{inline_keyboard:[
  [{text:'⚔️ Attack',callback_data:'attack'},{text:'🔥 Skill',callback_data:'skill'}],
  [{text:'🧪 Potion',callback_data:'potion'},{text:'🏃 Run',callback_data:'run'}]
]}};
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
  return `[ENEMY ENCOUNTER]\n${b.name} Lv.${b.level}\nEnemy HP: ${Math.max(b.hp,0)}/${b.maxHp}\n\nYour HP: ${Math.max(p.hp,0)}/${p.maxHp}\nClass: ${p.class?classes[p.class].name:'None'}\nWeapon: ${weapons[p.weapon].name}\nPotions: ${p.potions}\n\n${log}`;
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
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:`[SYSTEM] Class selected: ${classes[chosen].name}\nSkill: ${classes[chosen].skillName}\nHP: ${p.hp}/${p.maxHp}`});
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
            else if(p.gold<next.price) msg=`[SYSTEM] Need ${next.price} Gold.`;
            else {p.gold-=next.price;p.weapon++;msg=`[SYSTEM] Equipped ${next.name}!`;}
          }
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:msg+'\n\n'+shopText(p),...shopButtons});
          continue;
        }

        const b=battles[q.from.id];
        if(!b) continue;
        const cls=classes[p.class];
        let log='';
        if(q.data==='run'){
          delete battles[q.from.id];
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:'[SYSTEM] You escaped safely.'});
          continue;
        }
        if(q.data==='potion'){
          if(p.potions<=0) log='No potions left!';
          else {p.potions--;p.hp=Math.min(p.maxHp,p.hp+40);log='You used a potion. +40 HP';}
        } else {
          let dmg=q.data==='skill'
            ? Math.floor((Math.floor(Math.random()*18)+15)*cls.skill)
            : Math.floor(Math.random()*12)+8+cls.atk;
          dmg+=weapons[p.weapon].dmg;
          if(p.class==='berserker' && p.hp<p.maxHp/2) dmg=Math.floor(dmg*1.5);
          const action=q.data==='skill'?cls.skillName:'Attack';
          const missChance=p.class==='archer'?0.02:0.1;
          if(Math.random()<cls.crit){dmg*=2;log=`CRITICAL! ${action} dealt ${dmg} damage!`;}
          else if(Math.random()<missChance){dmg=0;log=`${action} missed!`;}
          else log=`${action} dealt ${dmg} damage.`;
          b.hp-=dmg;
          if(dmg>0 && p.class==='necromancer'){const heal=Math.floor(dmg*0.3);p.hp=Math.min(p.maxHp,p.hp+heal);log+=`\nSoul Drain healed +${heal} HP.`;}
          if(dmg>0 && p.class==='paladin' && q.data==='skill'){p.hp=Math.min(p.maxHp,p.hp+15);log+=`\nHoly light healed +15 HP.`;}
        }
        if(b.hp<=0){
          p.exp+=b.exp;p.gold+=b.gold;let extra='';
          if(p.exp>=100){p.level++;p.exp-=100;p.maxHp+=20;p.hp=p.maxHp;extra=`\n[SYSTEM] LEVEL UP! Level ${p.level}`;}
          delete battles[q.from.id];
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:`[VICTORY]\nYou defeated ${b.name}!\n+${b.exp} EXP, +${b.gold} Gold${extra}`});
          continue;
        }
        if(p.class==='monk' && Math.random()<0.25){
          log+=`\nYou dodged ${b.name}'s attack!`;
        } else {
          const enemyDmg=Math.floor(Math.random()*b.atk)+3;
          p.hp-=enemyDmg;
          log+=`\n${b.name} hit you for ${enemyDmg} damage.`;
        }
        if(p.hp<=0){
          p.hp=p.maxHp;p.gold=Math.max(0,p.gold-20);delete battles[q.from.id];
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:'[SYSTEM] You died. Respawning...\n-20 Gold'});
          continue;
        }
        await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:battleText(p,b,log),...battleButtons});
        continue;
      }

      const msg=u.message;
      if(!msg||!msg.text) continue;
      const p=getPlayer(msg.from);
      const cmd=msg.text.split(' ')[0].split('@')[0];

      if(cmd==='/ping') await send(msg.chat.id,'[SYSTEM] Pong. Player connection stable.');
      else if(cmd==='/start') await send(msg.chat.id,`[SYSTEM] Welcome, Player ${p.name}.\nChoose your class with /class`);
      else if(cmd==='/menu') await send(msg.chat.id,'[SYSTEM MENU]\n/profile - View status\n/class - Choose class\n/hunt - Hunt monsters\n/shop - Buy items\n/heal - Heal for 30 Gold\n/daily - Claim daily reward\n/ping - Check bot');
      else if(cmd==='/class') await send(msg.chat.id,`[CHOOSE YOUR CLASS]\nCurrent: ${p.class?classes[p.class].name:'None'}\n\n🛡️ Warrior: +30 HP, Heavy Slash\n🔮 Mage: Fireball x1.8\n🗡️ Assassin: 35% Crit\n✨ Paladin: Skill heals +15 HP\n💀 Necromancer: Steals HP\n🏹 Archer: Almost never misses\n🔥 Berserker: +50% DMG when HP low\n🥋 Monk: 25% dodge\n\n${p.class?'Changing class costs 100 Gold.':'First choice is FREE.'}`,classButtons);
      else if(cmd==='/profile') await send(msg.chat.id,`[STATUS]\nName: ${p.name}\nClass: ${p.class?classes[p.class].name:'None'}\nLevel: ${p.level}\nEXP: ${p.exp}/100\nHP: ${p.hp}/${p.maxHp}\nGold: ${p.gold}\nWeapon: ${weapons[p.weapon].name}\nPotions: ${p.potions}`);
      else if(cmd==='/shop') await send(msg.chat.id,shopText(p),shopButtons);
      else if(cmd==='/heal'){
        if(p.gold<30) await send(msg.chat.id,'[SYSTEM] Not enough Gold. Need 30.');
        else {p.gold-=30;p.hp=p.maxHp;await send(msg.chat.id,'[SYSTEM] HP fully restored. -30 Gold');}
      }
      else if(cmd==='/daily'){
        if(Date.now()-p.lastDaily<86400000) await send(msg.chat.id,'[SYSTEM] Daily reward already claimed.');
        else {p.lastDaily=Date.now();p.gold+=50;p.potions++;await send(msg.chat.id,`[SYSTEM] Daily claimed: +50 Gold, +1 Potion\nGold: ${p.gold}`);}
      }
      else if(cmd==='/hunt'){
        if(!p.class){await send(msg.chat.id,'[SYSTEM] Choose a class first: /class');continue;}
        const m=monsters[Math.floor(Math.random()*monsters.length)];
        const b={...m,level:p.level,maxHp:m.hp+p.level*5,hp:m.hp+p.level*5};
        battles[msg.from.id]=b;
        await send(msg.chat.id,battleText(p,b,'Choose your action.'),battleButtons);
      }
    }
  }catch(e){console.log(e);}
  poll();
}
console.log('Telegram bot started');
poll();