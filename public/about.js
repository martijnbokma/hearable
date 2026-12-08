/* global Hearable */
(function () {
  'use strict';

  var I18N = {
    nl: {
      metaTitle: 'Over de maker · Hearable',
      metaDescription: 'Martijn Bokma is zelf slechthorend en ontwikkelt Hearable om gesprekken aan tafel toegankelijker te maken voor lotgenoten en meer begrip te kweken bij horenden.',
      skipLink: 'Ga naar de hoofdinhoud',
      navHome: 'Start',
      navAria: 'Pagina',
      homeLinkAria: 'Homepage van Hearable',
      toggleTheme: 'Wissel tussen licht en donker thema',
      heroFactsAria: 'Kenmerken van het project',
      heroKicker: 'De maker achter Hearable',
      heroTitle: 'Ik bouw Hearable omdat ik zelf slechthorend ben',
      heroLead: 'Ik ben Martijn Bokma. Als slechthorende weet ik hoeveel energie gesprekken, afspraken en ontmoetingen kunnen kosten. Met Hearable wil ik lotgenoten een praktisch hulpmiddel geven dat hun dagelijks leven makkelijker maakt. Tegelijk wil ik meer begrip kweken bij mensen die zelf goed horen.',
      heroFact1: 'Eigen ervaring',
      heroFact1Sub: 'Gebouwd vanuit dagelijkse praktijk',
      heroFact2: 'Aan tafel bedacht',
      heroFact2Sub: 'Voor gesprekken zoals ze echt verlopen',
      heroFact3: 'Open source',
      heroFact3Sub: 'Controleerbaar en samen te verbeteren',
      portraitRole: 'Maker van Hearable',
      portraitTag: 'zelf slechthorend',
      dailyKicker: 'Wat ik elke dag meemaak',
      dailyTitle: 'Een gesprek volgen draait om meer dan volume',
      dailyLead: 'Veel mensen denken dat slechthorend zijn vooral betekent dat alles zachter klinkt. In de praktijk gaat het ook om ruis, tempo, onverwachte sprekerswisselingen en de energie die het kost om een gesprek te blijven volgen.',
      dailyCard1Title: 'Rumoer verandert alles',
      dailyCard1Body: 'Eén rustige stem verstaan lukt vaak nog goed. In een drukke ruimte vallen woorden sneller weg en kost het veel meer moeite om het gesprek vast te houden.',
      dailyCard2Title: 'Tempo en sprekerswisselingen',
      dailyCard2Body: 'Zodra mensen snel op elkaar reageren, wordt het lastiger om bij te blijven. Weten wie aan het woord is maakt dan meteen verschil.',
      dailyCard3Title: 'Begrip begint bij zichtbaarheid',
      dailyCard3Body: 'Wie niet slechthorend is, ziet vaak niet hoeveel aandacht en energie een gewoon gesprek kan vragen. Door hier open over te zijn, wil ik die blinde vlek kleiner maken.',
      whyKicker: 'Waarom Hearable bestaat',
      whyTitle: 'Ik wil iets maken dat ik zelf aan tafel zou willen gebruiken',
      whyBody1: 'Hearable is ontstaan vanuit mijn eigen ervaring. Daardoor liggen de eisen dicht bij de praktijk: de app opent snel in de browser, blijft op afstand rustig leesbaar en laat duidelijk zien wie er spreekt. Mensen die alleen even meedoen hoeven niets te installeren en geen account aan te maken.',
      whyBody2: 'Een gesprek aan tafel is persoonlijk en vraagt om zorgvuldige privacykeuzes. De server slaat geen audio op en elke spreker kan kiezen voor Lokale AI op het eigen apparaat.',
      principle1Title: 'Praktisch voor lotgenoten',
      principle1Body: 'De techniek moet in echte gesprekken iets concreets oplossen. Je hoeft dan minder te gokken en minder achterop te raken. Het volgen van een gesprek kost minder energie.',
      principle2Title: 'Begrip bij horenden',
      principle2Body: 'Door de ervaring zichtbaar te maken, ontstaat er meer begrip voor wat er aan tafel gebeurt en waarom kleine drempels groot kunnen voelen.',
      principle3Title: 'Open en controleerbaar',
      principle3Body: 'Hearable is open source. Anderen kunnen meekijken, feedback geven en helpen om Hearable in de praktijk beter te maken.',
      compassKicker: 'Persoonlijke ervaring als kompas',
      compassTitle: 'Ik deel mijn ervaring om Hearable beter te maken',
      compassBody1: 'Openheid over waarom Hearable bestaat maakt ook duidelijk welke keuzes belangrijk zijn: snel starten, rustig lezen, duidelijk zijn over privacy en feedback uit echte gesprekken serieus nemen.',
      compassBody2: 'Die openheid werkt twee kanten op. Lotgenoten kunnen hun eigen situatie erin herkennen. Horende gesprekspartners krijgen een beter beeld van de aandacht en energie die het meelezen van een gesprek vraagt.',
      ctaKicker: 'Praat mee',
      ctaTitle: 'Jouw ervaring kan Hearable beter maken',
      ctaBody: 'Ben je zelf slechthorend of doof, of heb je bij anderen gezien hoe lastig een tafelgesprek kan zijn? Deel wat werkt, wat schuurt en wat je mist. Feedback uit de praktijk helpt meer dan mooie beloftes.',
      ctaPrimary: 'Deel je idee of feedback',
      ctaSecondary: 'Start een gesprek',
      footerNote: 'Hearable is open source en gemaakt voor toegankelijke gesprekken.',
      footerHome: 'Terug naar de homepage'
    },
    en: {
      metaTitle: 'About the maker · Hearable',
      metaDescription: 'Martijn Bokma is hard of hearing himself and builds Hearable to make table conversations easier for people like him and clearer for hearing people.',
      skipLink: 'Skip to main content',
      navHome: 'Home',
      navAria: 'Page',
      homeLinkAria: 'Hearable homepage',
      toggleTheme: 'Switch light or dark theme',
      heroFactsAria: 'Project characteristics',
      heroKicker: 'The maker behind Hearable',
      heroTitle: 'I build Hearable because I am hard of hearing myself',
      heroLead: 'I am Martijn Bokma. My hearing loss shapes how conversations, appointments, and meetings feel for me every day. With Hearable I want to give people like me something practical that makes life easier. At the same time I want to create more understanding among hearing people.',
      heroFact1: 'Personal experience',
      heroFact1Sub: 'Built from everyday practice',
      heroFact2: 'Designed at the table',
      heroFact2Sub: 'For real conversations and barriers',
      heroFact3: 'Open source',
      heroFact3Sub: 'Inspectable and improved together',
      portraitRole: 'Maker of Hearable',
      portraitTag: 'hard of hearing',
      dailyKicker: 'What I carry every day',
      dailyTitle: 'Following a conversation takes more than volume',
      dailyLead: 'Many people think hearing loss mostly means sound arrives more softly. In practice it is also about noise, pace, sudden turn-taking, and the energy it takes to keep following.',
      dailyCard1Title: 'Noise changes everything',
      dailyCard1Body: 'Understanding one calm voice can work well. In a busy room, words disappear faster and holding on to the conversation takes much more effort.',
      dailyCard2Title: 'Pace and turn-taking',
      dailyCard2Body: 'When people respond to each other quickly, catching up becomes harder. Knowing who is speaking makes an immediate difference.',
      dailyCard3Title: 'Understanding starts with visibility',
      dailyCard3Body: 'People who are not hard of hearing often do not see how much attention and energy an ordinary conversation can take. By being open about that, I hope to make that blind spot smaller.',
      whyKicker: 'Why Hearable exists',
      whyTitle: 'I want to build something I would use at the table myself',
      whyBody1: 'Hearable comes from personal experience. That keeps the requirements close to practice: open quickly in a browser, read calmly from across the table, see who is speaking, and avoid apps or accounts for people who are only joining for a moment.',
      whyBody2: 'The privacy choices belong there too. A conversation at a table is personal. The server never stores audio, and each speaker can choose Local AI on their own device.',
      principle1Title: 'Practical for people like me',
      principle1Body: 'The technology has to solve something in real conversations: less guessing, less catching up, and less energy lost to simply following.',
      principle2Title: 'Understandable for hearing people',
      principle2Body: 'Making the experience visible helps people understand what happens at the table and why small barriers can feel large.',
      principle3Title: 'Open and inspectable',
      principle3Body: 'Hearable is open source. Other people can inspect it, share feedback, and help improve what does not work well enough yet.',
      compassKicker: 'Personal experience as a compass',
      compassTitle: 'I share my experience because it makes the product better',
      compassBody1: 'Being open about why Hearable exists also clarifies which choices matter: direct access, a readable screen, visible privacy, and room for feedback from real conversations.',
      compassBody2: 'That openness works in two directions. People with hearing loss may recognize their own situation. Hearing conversation partners get a clearer picture of what it takes when someone wants to read along.',
      ctaKicker: 'Talk with me',
      ctaTitle: 'Your experience can make Hearable better',
      ctaBody: 'Are you hard of hearing or deaf yourself, or have you seen how difficult a table conversation can be? Share what works, what feels wrong, and what you miss. Real-world feedback helps more than polished promises.',
      ctaPrimary: 'Share an idea or feedback',
      ctaSecondary: 'Start a conversation',
      footerNote: 'Hearable is an open source project for accessible conversations.',
      footerHome: 'Back to the homepage'
    }
  };

  function setMeta(selector, attr, value) {
    var el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  }

  function updatePageMeta(lang, t) {
    document.title = t.metaTitle;
    document.documentElement.lang = lang;
    setMeta('meta[name="description"]', 'content', t.metaDescription);
    setMeta('meta[property="og:title"]', 'content', t.metaTitle);
    setMeta('meta[property="og:description"]', 'content', t.metaDescription);
    setMeta('meta[name="twitter:title"]', 'content', t.metaTitle);
    setMeta('meta[name="twitter:description"]', 'content', t.metaDescription);

    var portrait = document.getElementById('makerPortrait');
    if (portrait) {
      var alt = portrait.getAttribute('data-alt-' + lang);
      if (alt) portrait.setAttribute('alt', alt);
    }
  }

  Hearable.initTheme(document.getElementById('themeToggle'));
  Hearable.initI18n(I18N, document.getElementById('langToggle'), updatePageMeta);
})();
