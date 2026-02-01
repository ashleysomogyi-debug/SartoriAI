import amandaFoster from "@/assets/personas/amanda-foster.png";
import davidPark from "@/assets/personas/david-park.png";
import gregSimmons from "@/assets/personas/greg-simmons.png";
import heidiBrockmeyer from "@/assets/personas/heidi-brockmeyer.png";
import karenWhitmore from "@/assets/personas/karen-whitmore.png";
import lindaWu from "@/assets/personas/linda-wu.png";
import marcusThompson from "@/assets/personas/marcus-thompson.png";
import mayaPatel from "@/assets/personas/maya-patel.png";
import rickMorrison from "@/assets/personas/rick-morrison.png";
import robertSterling from "@/assets/personas/robert-sterling.png";
import sarahChen from "@/assets/personas/sarah-chen.png";

export interface PersonaProfile {
  staticAvatar: string;
  videoPresenter: string;
  gender: "male" | "female";
  ageGroup: "young" | "middle" | "senior";
  voiceStyle: string;
}

export const GENDER_AVATARS = {
  female: "https://clips-presenters.d-id.com/v2/Amber/0zSz8kflCN/OUM7xZOuD5/image.png",
  male: "https://clips-presenters.d-id.com/v2/Adam/0GLJgELXjc/j0HIbyxjap/image.png",
} as const;

const DID_PRESENTERS = {
  adam: "https://clips-presenters.d-id.com/v2/Adam/0GLJgELXjc/j0HIbyxjap/image.png",
  william: "https://clips-presenters.d-id.com/v2/William_NoHands_BlackShirt_GreenScreen/1tBxWRlClh/wlUp9qlBmz/image.png",
  darren: "https://clips-presenters.d-id.com/v2/darren/88QjSpCkcq/WxKwqVL9H4/image.png",
  eugene: "https://clips-presenters.d-id.com/v2/eugene_black_shirt_lobby/CthhIOV7vW/GrsTVHDhB7/image.png",
  frank: "https://clips-presenters.d-id.com/v2/Frank_NoHands_GreyJacket_CoffeeShop/HT3CCjVvV3/lqbOUGqSDE/image.png",
  lily: "https://clips-presenters.d-id.com/v2/Lily_NoHands_RedShirt_Office/JDOtgQlb_L/XuasfjTBLY/image.png",
  anita: "https://clips-presenters.d-id.com/v2/anita/Os4oKCBIgZ/yTLykkbYHr/image.png",
  amber: "https://clips-presenters.d-id.com/v2/Amber/0zSz8kflCN/OUM7xZOuD5/image.png",
  fiona: "https://clips-presenters.d-id.com/v2/Fiona_NoHands_BlackJacket_ClassRoom/1BOeggEufb/dbRUIwY6KY/image.png",
  alyssa: "https://clips-presenters.d-id.com/v2/Alyssa_NoHands_BlackShirt_Home/Mvn6Nalx90/y0J6MTfOaZ/image.png",
  mary: "https://clips-presenters.d-id.com/v2/Mary_NoHands_PurpleShirt_Office/vA__Ta4xnN/ce7awSA_b3/image.png",
  diana: "https://clips-presenters.d-id.com/v2/diana/so9Pg73d6N/T5Ts5WC1R0/image.png",
} as const;

export const PERSONA_PROFILES: Record<string, PersonaProfile> = {
  "sarah chen": {
    staticAvatar: sarahChen,
    videoPresenter: DID_PRESENTERS.lily,
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "david park": {
    staticAvatar: davidPark,
    videoPresenter: DID_PRESENTERS.eugene,
    gender: "male",
    ageGroup: "middle",
    voiceStyle: "male_professional"
  },
  "linda wu": {
    staticAvatar: lindaWu,
    videoPresenter: DID_PRESENTERS.lily,
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "maya patel": {
    staticAvatar: mayaPatel,
    videoPresenter: DID_PRESENTERS.anita,
    gender: "female",
    ageGroup: "young",
    voiceStyle: "female_professional"
  },
  "dr. maya patel": {
    staticAvatar: mayaPatel,
    videoPresenter: DID_PRESENTERS.anita,
    gender: "female",
    ageGroup: "young",
    voiceStyle: "female_professional"
  },
  "greg simmons": {
    staticAvatar: gregSimmons,
    videoPresenter: DID_PRESENTERS.adam,
    gender: "male",
    ageGroup: "middle",
    voiceStyle: "male_professional"
  },
  "karen whitmore": {
    staticAvatar: karenWhitmore,
    videoPresenter: DID_PRESENTERS.mary,
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "heidi brockmeyer": {
    staticAvatar: heidiBrockmeyer,
    videoPresenter: DID_PRESENTERS.fiona,
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "richard 'rick' morrison": {
    staticAvatar: rickMorrison,
    videoPresenter: DID_PRESENTERS.frank,
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_british"
  },
  "rick morrison": {
    staticAvatar: rickMorrison,
    videoPresenter: DID_PRESENTERS.frank,
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_british"
  },
  "marcus thompson": {
    staticAvatar: marcusThompson,
    videoPresenter: DID_PRESENTERS.william,
    gender: "male",
    ageGroup: "middle",
    voiceStyle: "male_professional"
  },
  "valeria cruz": {
    staticAvatar: amandaFoster,
    videoPresenter: DID_PRESENTERS.diana,
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "alessandro flores": {
    staticAvatar: robertSterling,
    videoPresenter: DID_PRESENTERS.darren,
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_professional"
  },
  "amanda foster": {
    staticAvatar: amandaFoster,
    videoPresenter: DID_PRESENTERS.alyssa,
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "robert sterling": {
    staticAvatar: robertSterling,
    videoPresenter: DID_PRESENTERS.frank,
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_british"
  }
};

export function getPersonaProfile(name: string | undefined | null): PersonaProfile | null {
  if (!name) return null;
  const normalizedName = name.toLowerCase().trim();
  return PERSONA_PROFILES[normalizedName] || null;
}

export function inferGenderFromName(name: string | undefined | null): "male" | "female" {
  if (!name) return "female";
  
  const profile = getPersonaProfile(name);
  if (profile) return profile.gender;
  
  const femaleNames = [
    "sarah", "maya", "linda", "karen", "heidi", "valeria", "alice",
    "jennifer", "jessica", "michelle", "amanda", "stephanie", "nicole",
    "elizabeth", "margaret", "diane", "nancy", "emily", "emma", "olivia",
    "sophia", "isabella", "mia", "charlotte", "ava", "amelia"
  ];
  
  const maleNames = [
    "alessandro", "greg", "richard", "rick", "david", "marcus", "james",
    "john", "robert", "michael", "william", "daniel", "matthew", "andrew",
    "joseph", "christopher", "anthony", "mark", "thomas", "steven", "paul",
    "kevin", "brian", "george", "edward", "ronald", "timothy", "jason"
  ];
  
  const firstName = name.split(" ")[0].toLowerCase();
  
  if (femaleNames.some(n => firstName.includes(n))) {
    return "female";
  }
  if (maleNames.some(n => firstName.includes(n))) {
    return "male";
  }
  
  return "female";
}

export function getGenderAwareAvatar(
  existingAvatar: string | undefined | null,
  gender: "male" | "female" = "female"
): string {
  if (existingAvatar && existingAvatar.startsWith("https://")) {
    return existingAvatar;
  }
  return GENDER_AVATARS[gender];
}

export function getStaticAvatarForPersona(
  persona: { 
    avatar?: string; 
    imageUrl?: string; 
    gender?: string; 
    name?: string;
  } | null | undefined
): string {
  if (!persona) {
    return GENDER_AVATARS.female;
  }
  
  const profile = getPersonaProfile(persona.name);
  if (profile) {
    return profile.staticAvatar;
  }
  
  const existingAvatar = persona.avatar || persona.imageUrl;
  if (existingAvatar && (existingAvatar.startsWith("https://") || existingAvatar.startsWith("/"))) {
    return existingAvatar;
  }
  
  const gender = (persona.gender as "male" | "female") || inferGenderFromName(persona.name);
  return GENDER_AVATARS[gender];
}

export function getVideoPresenterForPersona(
  persona: { 
    avatar?: string; 
    imageUrl?: string; 
    gender?: string; 
    name?: string;
  } | null | undefined
): string {
  if (!persona) {
    return GENDER_AVATARS.female;
  }
  
  const profile = getPersonaProfile(persona.name);
  if (profile) {
    return profile.videoPresenter;
  }
  
  const existingAvatar = persona.avatar || persona.imageUrl;
  if (existingAvatar && existingAvatar.startsWith("https://")) {
    return existingAvatar;
  }
  
  const gender = (persona.gender as "male" | "female") || inferGenderFromName(persona.name);
  return GENDER_AVATARS[gender];
}

export function getAvatarForPersona(
  persona: { 
    avatar?: string; 
    imageUrl?: string; 
    gender?: string; 
    name?: string;
  } | null | undefined
): string {
  return getStaticAvatarForPersona(persona);
}

export function getVoiceStyleForPersona(name: string | undefined | null): string {
  const profile = getPersonaProfile(name);
  if (profile) {
    return profile.voiceStyle;
  }
  const gender = inferGenderFromName(name);
  return gender === "male" ? "male_professional" : "female_professional";
}
