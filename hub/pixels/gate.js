// Names only, Riot Data Dragon 16.24.1 (en_US).
const NAMES = ["Aatrox","Ahri","Akali","Akshan","Alistar","Ambessa","Amumu","Anivia","Annie","Aphelios","Ashe","Aurelion Sol","Aurora","Azir","Bard","Bel\u0027Veth","Blitzcrank","Brand","Braum","Briar","Caitlyn","Camille","Cassiopeia","Cho\u0027Gath","Corki","Darius","Diana","Dr. Mundo","Draven","Ekko","Elise","Evelynn","Ezreal","Fiddlesticks","Fiora","Fizz","Galio","Gangplank","Garen","Gnar","Gragas","Graves","Gwen","Hecarim","Heimerdinger","Hwei","Illaoi","Irelia","Ivern","Janna","Jarvan IV","Jax","Jayce","Jhin","Jinx","Kai\u0027Sa","Kalista","Karma","Karthus","Kassadin","Katarina","Kayle","Kayn","Kennen","Kha\u0027Zix","Kindred","Kled","Kog\u0027Maw","K\u0027Sante","LeBlanc","Lee Sin","Leona","Lillia","Lissandra","Locke","Lucian","Lulu","Lux","Malphite","Malzahar","Maokai","Master Yi","Mel","Milio","Miss Fortune","Mordekaiser","Morgana","Naafiri","Nami","Nasus","Nautilus","Neeko","Nidalee","Nilah","Nocturne","Nunu \u0026 Willump","Olaf","Orianna","Ornn","Pantheon","Poppy","Pyke","Qiyana","Quinn","Rakan","Rammus","Rek\u0027Sai","Rell","Renata Glasc","Renekton","Rengar","Riven","Rumble","Ryze","Samira","Sejuani","Senna","Seraphine","Sett","Shaco","Shen","Shyvana","Singed","Sion","Sivir","Skarner","Smolder","Sona","Soraka","Swain","Sylas","Syndra","Tahm Kench","Taliyah","Talon","Taric","Teemo","Thresh","Tristana","Trundle","Tryndamere","Twisted Fate","Twitch","Udyr","Urgot","Varus","Vayne","Veigar","Vel\u0027Koz","Vex","Vi","Viego","Viktor","Vladimir","Volibear","Warwick","Wukong","Xayah","Xerath","Xin Zhao","Yasuo","Yone","Yorick","Yunara","Yuumi","Zaahen","Zac","Zed","Zeri","Ziggs","Zilean","Zoe","Zyra"];

// Pixel Post's crop, sharpening and guessing flow, scoped to the checkpoint card.
const pictures = [
  { name: 'Teemo', crop: [250, 0, 800], clue: 'A tiny scout leaves traps in the grass.', others: ['Bard','Ivern','Ziggs'] },
  { name: 'Lux', crop: [351, 0, 784], clue: 'Think of the Lady of Luminosity.', others: ['Leona','Seraphine','Morgana'] },
];

export function mountPixelGate(host, onUnlock) {
  const $ = id => host.querySelector('#'+id);
  const rounds = [];
  let stopped=false, timer;
  host.innerHTML=`
      <header><span id="progress"></span><span id="mistakes"></span></header>
      <div id="steps" aria-hidden="true"></div>
      <div id="picture">
        <canvas id="clue" width="768" height="576" role="img" aria-label="Pixel picture clue"></canvas>
        <span id="resolution"></span>
        <div id="answer" hidden></div>
      </div>
      <div id="question"><h2>Who is it?</h2><button id="hint">✧ Hint</button></div>
      <form id="form">
        <div class="entry">
          <input id="guess" type="text" aria-label="Champion name" placeholder="Type a champion name" autocomplete="off" spellcheck="false" maxlength="60" enterkeyhint="go" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="matches">
          <button type="submit" class="btn primary" aria-label="Submit guess">Guess</button>
        </div>
        <div id="matches" role="listbox" hidden></div>
      </form>
      <div class="divider">or pick a name</div>
      <div id="choices"></div>
      <p id="feedback" role="status" aria-live="polite"></p>`;
  host.inert=true;
  $('feedback').textContent='Loading pictures...';
  Promise.all(pictures.map(loadPicture)).then(loaded=>{
    if (stopped) return;
    rounds.push(...loaded.filter(Boolean));
    if (!rounds.length) {
      host.inert=false;
      host.textContent='Pictures unavailable. Refresh to try again.';
      return;
    }
    host.inert=false;
    index=0;
    deal();
  });

  async function loadPicture(round) {
    const image = new Image();
    image.src = new URL(round.name.toLowerCase()+'.jpg', import.meta.url).href;
    try {
      await image.decode();
    } catch {
      return null;
    }
    const [x,y,width] = round.crop;
    const crop = document.createElement('canvas');
    crop.width = $('clue').width;
    crop.height = $('clue').height;
    crop.getContext('2d').drawImage(image,x,y,width,width*3/4,0,0,crop.width,crop.height);
    return {...round, image:crop};
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sizes = [8,12,16,24,32,48,64,$('clue').width];
  const buffer = document.createElement('canvas');
  const input = $('guess');
  const normalize = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  let index, wrong, hint, locked, original, picked = -1;

  function celebrate(parent, count) {
    if (reduced.matches) return;
    for (let i=0;i<count;i++) {
      const bit=document.createElement('i');
      bit.className='bit';
      bit.style.background=['#ffc47f','#8effd0','#fa819f','#b7a3ff'][i%4];
      bit.style.setProperty('--dx',(Math.random()-.5)*parent.clientWidth+'px');
      bit.style.setProperty('--dy',-(25+Math.random()*parent.clientHeight*.65)+'px');
      bit.style.animationDelay=Math.random()*.25+'s';
      parent.append(bit);
      bit.addEventListener('animationend',()=>bit.remove(),{once:true});
    }
  }

  function draw(across) {
    const canvas=$('clue'), g=canvas.getContext('2d');
    const clear=across===original.width;
    canvas.classList.toggle('clear',clear);
    if(clear) {
      g.drawImage(original,0,0);
      $('resolution').textContent='Clear';
      return;
    }
    buffer.width=across;
    buffer.height=Math.round(across*original.height/original.width);
    const tiny=buffer.getContext('2d');
    tiny.imageSmoothingQuality='high';
    tiny.drawImage(original,0,0,across,buffer.height);
    g.imageSmoothingEnabled=false;
    g.drawImage(buffer,0,0,canvas.width,canvas.height);
    $('resolution').textContent = across+' × '+buffer.height;
  }

  function status() {
    $('mistakes').textContent=wrong+' wrong '+(wrong===1?'guess':'guesses');
    $('feedback').textContent = hint || wrong>=3 ? rounds[index].clue :
      wrong ? 'A little clearer now. Try another name!' : 'Wrong guesses sharpen the picture. Keep trying!';
  }

  function deal() {
    const current=rounds[index];
    wrong=0; hint=false; locked=false;
    original=current.image;
    $('progress').textContent='Picture '+(index+1)+' of '+rounds.length;
    $('steps').replaceChildren(...rounds.map((_,i)=>{
      const step=document.createElement('i');
      step.className=i<index?'done':i===index?'now':'';
      return step;
    }));
    $('answer').hidden=true;
    $('picture').classList.remove('solved');
    host.classList.remove('locked');
    $('hint').textContent='✧ Hint';
    input.value='';
    closeMatches();
    const options=[current.name,...current.others.filter(name=>NAMES.includes(name))];
    for(let i=options.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [options[i],options[j]]=[options[j],options[i]];
    }
    $('choices').replaceChildren(...options.map(name=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='btn alt';
      button.textContent=name;
      button.onclick=()=>guess(name);
      return button;
    }));
    draw(sizes[0]);
    status();
  }

  $('hint').onclick=()=>{
    if(locked)return;
    hint=true;
    $('hint').textContent='Starts with '+rounds[index].name[0];
    status();
  };

  function guess(name) {
    if (locked || !normalize(name)) return;
    closeMatches();
    const answer=rounds[index].name;
    input.value='';
    if (normalize(name)!==normalize(answer)) {
      wrong++;
      draw(sizes[Math.min(wrong,sizes.length-1)]);
      status();
      for(const button of $('choices').children) {
        if(normalize(button.textContent)===normalize(name)) button.disabled=true;
      }
      if(!reduced.matches) $('picture').animate([{opacity:.67},{opacity:1}],{duration:280});
      return;
    }
    locked=true;
    input.blur();
    draw(original.width);
    $('answer').textContent=answer+'!';
    $('answer').hidden=false;
    $('picture').classList.add('solved');
    $('steps').children[index].className='done';
    host.classList.add('locked');
    celebrate($('picture'),25);

    const last=index===rounds.length-1;
    $('feedback').textContent=last ? 'Invitation unlocked!' : answer+' is right! One more picture…';
    timer=setTimeout(()=>{
      if (last) { onUnlock(); return; }
      index++;
      deal();
      if(matchMedia('(pointer:fine)').matches) input.focus({preventScroll:true});
    }, reduced.matches ? 600 : 1650);
  }
  function closeMatches() {
    picked=-1;
    $('matches').hidden=true;
    $('matches').replaceChildren();
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  }
  input.oninput=()=>{
    closeMatches();
    const prefix=normalize(input.value);
    if (!prefix || locked) return;
    const matches=NAMES.filter(n=>normalize(n).startsWith(prefix)).slice(0,5);
    for(const name of matches) {
      const item=document.createElement('button');
      item.type='button';
      item.setAttribute('role','option');
      item.tabIndex=-1;
      item.id='opt'+$('matches').childElementCount;
      item.textContent=name;
      item.onpointerdown=e=>e.preventDefault();
      item.onclick=()=>guess(name);
      $('matches').append(item);
    }
    $('matches').hidden=!matches.length;
    input.setAttribute('aria-expanded',String(!!matches.length));
  };
  input.onkeydown=e=>{
    if(e.key==='Escape') closeMatches();
    const list=$('matches').children;
    if(!list.length || !['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    picked=e.key==='ArrowDown'?(picked+1)%list.length:picked<=0?list.length-1:picked-1;
    for(let i=0;i<list.length;i++)list[i].setAttribute('aria-selected',String(i===picked));
    input.setAttribute('aria-activedescendant',list[picked].id);
  };
  input.onblur=closeMatches;
  $('form').onsubmit=e=>{
    e.preventDefault();
    guess(picked<0?input.value:$('matches').children[picked].textContent);
  };

  return () => { stopped=true; clearTimeout(timer); };
}
