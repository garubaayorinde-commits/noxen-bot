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
// skill: [name, damage multiplier, effect]
// effect: heal / lifesteal / stun / crit
const classes = {
  warrior:{ name:'Warrior', hp:30, atk:5, crit:0.15, skills:[['Heavy Slash',1.2,''],['Shield Bash',1,'stun'],['Blade Storm',2.2,'']] },
  mage:{ name:'Mage', hp:-10, atk:0, crit:0.15, skills:[['Fireball',1.8,''],['Ice Shard',1.4,'stun'],['Meteor',2.8,'']] },
  assassin:{ name:'Assassin', hp:0, atk:3, crit:0.35, skills:[['Shadow Strike',1.3,'crit'],['Poison Blade',1.5,''],['Death Mark',2.5,'crit']] },
  paladin:{ name:'Paladin', hp:20, atk:2, crit:0.1, skills:[['Holy Smite',1.2,'heal'],['Divine Shield',0.8,'heal'],['Judgement',2.2,'heal']] },
  necromancer:{ name:'Necromancer', hp:-5, atk:1, crit:0.15, skills:[['Soul Drain',1.4,'lifesteal'],['Bone Spear',1.6,''],['Army of Dead',2.6,'lifesteal']] },
  archer:{ name:'Archer', hp:0, atk:4, crit:0.25, skills:[['Piercing Arrow',1.4,''],['Triple Shot',1.7,'crit'],['Rain of Arrows',2.6,'']] },
  berserker:{ name:'Berserker', hp:15, atk:6, crit:0.2, skills:[['Rage Blow',1.3,''],['Blood Swing',1.6,'lifesteal'],['Rampage',2.7,'']] },
  monk:{ name:'Monk', hp:10, atk:3, crit:0.2, skills:[['Palm Strike',1.3,''],['Dragon Kick',1.6,'stun'],['Thousand Fists',2.5,'crit']] }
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

function battleButtons(p,b){
  const s=classes[p.class].skills;
  const ult=b.ultCd>0?`🌟 Ultimate (${b.ultCd})`:`🌟 ${s[2][0]}`;
  return {reply_markup:{inline_keyboard:[
    [{text:'⚔️ Attack',callback_data:'attack'}],
    [{text:`🔥 ${s[0][0]}`,callback_data:'skill0'},{text:`💥 ${s[1][0]}`,callback_data:'skill1'}],
    [{text:ult,callback_data:'skill2'}],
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
  return `[ENEMY ENCOUNTER]\n${b.name} Lv.${b.level}\nEnemy HP: ${Math.max(b.hp,0)}/${b.maxHp}\n\nYour HP: ${Math.max(p.hp,0)}/${p.maxHp}\nClass: ${classes[p.class].name}\nWeapon: ${weapons[p.weapon].name}\nPotions: ${p.potions}\n\n${log}`;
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
          const s=classes[chosen].skills;
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:`[SYSTEM] Class selected: ${classes[chosen].name}\nSkills: ${s[0][0]}, ${s[1][0]}, ${s[2][0]} (Ultimate)\nHP: ${p.hp}/${p.maxHp}`});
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
        let log='', stunned=false;

        if(q.data==='run'){
          delete battles[q.from.id];
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:'[SYSTEM] You escaped safely.'});
          continue;
        }
        if(q.data==='skill2' && b.ultCd>0){
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:battleText(p,b,`Ultimate on cooldown: ${b.ultCd} turn(s) left.`),...battleButtons(p,b)});
          continue;
        }
        if(b.ultCd>0) b.ultCd--;

        if(q.data==='potion'){
          if(p.potions<=0) log='No potions left!';
          else {p.potions--;p.hp=Math.min(p.maxHp,p.hp+40);log='You used a potion. +40 HP';}
        } else if(q.data==='attack'){
          let dmg=Math.floor(Math.random()*12)+8+cls.atk+weapons[p.weapon].dmg;
          if(p.class==='berserker' && p.hp<p.maxHp/2) dmg=Math.floor(dmg*1.5);
          const missChance=p.class==='archer'?0.02:0.1;
          if(Math.random()<cls.crit){dmg*=2;log=`CRITICAL! Attack dealt ${dmg} damage!`;}
          else if(Math.random()<missChance){dmg=0;log='Attack missed!';}
          else log=`Attack dealt ${dmg} damage.`;
          b.hp-=dmg;
        } else {
          const idx=Number(q.data.replace('skill',''));
          const [skillName,mult,effect]=cls.skills[idx];
          let dmg=Math.floor((Math.floor(Math.random()*18)+15)*mult)+weapons[p.weapon].dmg;
          if(p.class==='berserker' && p.hp<p.maxHp/2) dmg=Math.floor(dmg*1.5);
          const critChance=cls.crit+(effect==='crit'?0.3:0);
          if(Math.random()<critChance){dmg*=2;log=`CRITICAL! ${skillName} dealt ${dmg} damage!`;}
          else log=`${skillName} dealt ${dmg} damage!`;
          b.hp-=dmg;
          if(effect==='heal'){p.hp=Math.min(p.maxHp,p.hp+15);log+='\nHealed +15 HP.';}
          if(effect==='lifesteal'){const heal=Math.floor(dmg*0.3);p.hp=Math.min(p.maxHp,p.hp+heal);log+=`\nStole +${heal} HP.`;}
          if(effect==='stun' && Math.random()<0.5){stunned=true;log+=`\n${b.name} is stunned!`;}
          if(idx===2) b.ultCd=3;
        }

        if(b.hp<=0){
          p.exp+=b.exp;p.gold+=b.gold;let extra='';
          if(p.exp>=100){p.level++;p.exp-=100;p.maxHp+=20;p.hp=p.maxHp;extra=`\n[SYSTEM] LEVEL UP! Level ${p.level}`;}
          delete battles[q.from.id];
          await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:`[VICTORY]\nYou defeated ${b.name}!\n+${b.exp} EXP, +${b.gold} Gold${extra}`});
          continue;
        }
        if(stunned){
          log+=`\n${b.name} cannot move.`;
        } else if(p.class==='monk' && Math.random()<0.25){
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
        await api('editMessageText',{chat_id:q.message.chat.id,message_id:q.message.message_id,text:battleText(p,b,log),...battleButtons(p,b)});
        continue;
      }

      const msg=u.message;
      if(!msg||!msg.text) continue;
      const p=getPlayer(msg.from);
      const cmd=msg.text.split(' ')[0].split('@')[0];

      if(cmd==='/ping') await send(msg.chat.id,'[SYSTEM] Pong. Player connection stable.');
      else if(cmd==='/start') await send(msg.chat.id,`[SYSTEM] Welcome, Player ${p.name}.\nChoose your class with /class`);
      else if(cmd==='/menu') await send(msg.chat.id,'[SYSTEM MENU]\n/profile - View status\n/class - Choose class\n/skills - View your skills\n/hunt - Hunt monsters\n/shop - Buy items\n/heal - Heal for 30 Gold\n/daily - Claim daily reward\n/ping - Check bot');
      else if(cmd==='/class') await send(msg.chat.id,`[CHOOSE YOUR CLASS]\nCurrent: ${p.class?classes[p.class].name:'None'}\n\n🛡️ Warrior | 🔮 Mage | 🗡️ Assassin | ✨ Paladin\n💀 Necromancer | 🏹 Archer | 🔥 Berserker | 🥋 Monk\n\nEach class has 3 skills + Ultimate.\n${p.class?'Changing class costs 100 Gold.':'First choice is FREE.'}`,classButtons);
      else if(cmd==='/skills'){
        if(!p.class) await send(msg.chat.id,'[SYSTEM] Choose a class first: /class');
        else {
          const s=classes[p.class].skills;
          await send(msg.chat.id,`[SKILLS - ${classes[p.class].name}]\n1. ${s[0][0]}\n2. ${s[1][0]}\n3. ${s[2][0]} (Ultimate, 3 turn cooldown)`);
        }
      }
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
        const b={...m,level:p.level,maxHp:m.hp+p.level*5,hp:m.hp+p.level*5,ultCd:0};
        battles[msg.from.id]=b;
        await send(msg.chat.id,battleText(p,b,'Choose your action.'),battleButtons(p,b));
      }
    }
  }catch(e){console.log(e);}
  poll();
}
console.log('Telegram bot started');
poll();
