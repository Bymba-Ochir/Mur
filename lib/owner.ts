export interface Owner {
  name: string;
  /** Why Mur exists, in the owner's own words. */
  story: { mn: string; en: string };
  /** A public address. Without one the card opens the site's own feedback form. */
  contact?: { label: string; href: string };
  /** Square picture in /public, for example '/owner.jpg'. */
  photo?: string;
}

/** Everything here is public. Until it is filled in, the section and its footer link stay off the site. */
export const OWNER: Owner | null = {
  name: 'Бямба-Очир',
  photo: '/owner.jpg',
  story: {
    mn: 'Анх хүмүүс гэр бүлийн гишүүнээс дутуугүй амьтнаа хайж олоход нь би яаж тусалж чадах вэ гэж бодоод хийж эхэлсэн. Эхлээд Улаанбаатарт муур, нохой, тэжээвэр амьтнаас эхлэхээр болсон. Гацсан газар, санал байвал доорх товчоор надад бичээрэй.',
    en: 'I started by asking how I could help people find animals that are as dear to them as family. I decided to start with cats, dogs and other pets in Ulaanbaatar. If you get stuck or have an idea, write to me with the button below.',
  },
};
