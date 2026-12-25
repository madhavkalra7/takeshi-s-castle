// What the commentator says: on screen, and as the voice is told to say it, with
// stage directions in brackets. tools/voice.mjs makes the recordings,
// public/game/audio/voice/<id><number>.mp3. Without them she is silent.
export const LINES = {
  go: [
    [
      "Chalo shuru! Gir mat jaana!",
      "[excited] चलो शुरू! [laughing] गिर मत जाना!",
    ],
    ["Bhaago bhai, bhaago!", "[shouting] भागो भाई, भागो!"],
    ["Paani thanda hai, sambhal ke!", "[teasing] पानी ठंडा है... संभल के!"],
    [
      "Ready ho? Toh dikhao apna jalwa!",
      "[playful] रेडी हो? तो दिखाओ अपना जलवा!",
    ],
  ],
  lead: [
    ["Ohho! Koi aur aage nikal gaya!", "[surprised] ओहो! कोई और आगे निकल गया!"],
    ["Lead badal gayi! Ab aaya maza!", "[excited] लीड बदल गई! अब आया मज़ा!"],
    [
      "Aage waala toh hawa se baatein kar raha hai!",
      "[amazed] आगे वाला तो हवा से बातें कर रहा है!",
    ],
  ],
  lead_me: [
    [
      "Tum sabse aage ho! Peeche mat dekhna!",
      "[excited] तुम सबसे आगे हो! [whispering] पीछे मत देखना!",
    ],
    [
      "Kya speed hai boss! Number one!",
      "[impressed] क्या स्पीड है बॉस! नंबर वन!",
    ],
    ["Uff! Kya daud rahe ho!", "[flirty] उफ़! क्या दौड़ रहे हो!"],
  ],
  splash: [
    ["Chhapaak! Koi nahane chala gaya!", "[laughing] छपाक! कोई नहाने चला गया!"],
    [
      "Swimming ki class baad mein, janaab!",
      "[teasing] स्विमिंग की क्लास बाद में, जनाब! [giggle]",
    ],
    ["Arre! Raasta idhar tha!", "[laughing] अरे! रास्ता इधर था!"],
    ["Ek aur gaya paani mein!", "[amused] एक और गया पानी में!"],
  ],
  splash_me: [
    [
      "Gaye paani mein! Koi baat nahi, wapas aao!",
      "[sympathetic] ओह, गए पानी में! कोई बात नहीं, वापस आओ!",
    ],
    [
      "Thanda paani, garam dimaag! Phir se!",
      "[playful] ठंडा पानी, गरम दिमाग! फिर से!",
    ],
    [
      "Haaye! Yeh jump thoda chhota reh gaya!",
      "[sigh] हाय! ये जंप थोड़ा छोटा रह गया!",
    ],
    [
      "Bheeg gaye? Phir bhi acche lag rahe ho!",
      "[flirty] भीग गए? फिर भी अच्छे लग रहे हो! [giggle]",
    ],
  ],
  many: [
    [
      "Ek saath itne log? Pool party chal rahi hai kya?",
      "[laughing] एक साथ इतने लोग? पूल पार्टी चल रही है क्या?",
    ],
    [
      "Sab ke sab paani mein! Kya scene hai!",
      "[laughing] सब के सब पानी में! क्या सीन है!",
    ],
  ],
  first: [
    [
      "Pehla khiladi pahunch gaya! Baaki sab kahan ho?",
      "[excited] पहला खिलाड़ी पहुँच गया! बाकी सब कहाँ हो?",
    ],
    ["Aur yeh finish! Kya daud thi!", "[shouting] और ये फिनिश! क्या दौड़ थी!"],
  ],
  first_me: [
    [
      "Jeet gaye! Aaj toh party banti hai!",
      "[ecstatic] जीत गए! आज तो पार्टी बनती है!",
    ],
    [
      "Pehla number! Kya baat, kya baat!",
      "[ecstatic] पहला नंबर! क्या बात, क्या बात!",
    ],
    ["Uff! Dil jeet liya tumne!", "[flirty] उफ़! दिल जीत लिया तुमने!"],
  ],
  done_me: [
    [
      "Pahunch gaye! Der aaye, durust aaye!",
      "[happy] पहुँच गए! देर आए, दुरुस्त आए!",
    ],
    ["Finish line paar! Shabaash!", "[proud] फिनिश लाइन पार! शाबाश!"],
  ],
  hurry: [
    ["Sirf bees second! Jaldi karo!", "[urgent] सिर्फ़ बीस सेकंड! जल्दी करो!"],
    [
      "Time khatam ho raha hai, daudo!",
      "[urgent] टाइम ख़त्म हो रहा है, दौड़ो!",
    ],
  ],
  out: [
    ["Ek aur bahar! Kaun tikega?", "[dramatic] एक और बाहर! कौन टिकेगा?"],
    ["Tata, bye bye!", "[teasing] टाटा, बाय बाय! [giggle]"],
  ],
  out_me: [
    ["Out! Par dil se khele!", "[warm] आउट! पर दिल से खेले!"],
    [
      "Khatam, tata! Agli baar pakka!",
      "[playful] ख़त्म, टाटा! अगली बार पक्का!",
    ],
  ],
  two: [
    [
      "Sirf do bache hain! Ab aayega maza!",
      "[excited] सिर्फ़ दो बचे हैं! अब आएगा मज़ा!",
    ],
  ],
  photo: [
    [
      "Baal baal ka farq! Kya race thi!",
      "[amazed] बाल बाल का फ़र्क! क्या रेस थी!",
    ],
  ],
  crown: [
    ["Taaj badal gaya! Pakdo, pakdo!", "[excited] ताज बदल गया! पकड़ो, पकड़ो!"],
    [
      "Naya raja aa gaya! Kitni der tikega?",
      "[teasing] नया राजा आ गया! कितनी देर टिकेगा?",
    ],
  ],
  boom: [
    [
      "Dhamaaka! Kisi ka toh kaam ho gaya!",
      "[laughing] धमाका! किसी का तो काम हो गया!",
    ],
  ],
  knock: [
    [
      "Guard ne uda diya! Entry band hai!",
      "[laughing] गार्ड ने उड़ा दिया! एंट्री बंद है!",
    ],
    [
      "Bina ticket andar? Guard bola nahi!",
      "[teasing] बिना टिकट अंदर? गार्ड बोला नहीं!",
    ],
  ],
  boss: [
    ["Machine hil gayi! Maaro, maaro!", "[excited] मशीन हिल गई! मारो, मारो!"],
  ],
  boss_won: [
    [
      "Machine khatam! Sab hero hain aaj!",
      "[ecstatic] मशीन ख़त्म! सब हीरो हैं आज!",
    ],
  ],
  gate: [
    ["Darwaza khula! Jaldi niklo!", "[urgent] दरवाज़ा खुला! जल्दी निकलो!"],
  ],
};
