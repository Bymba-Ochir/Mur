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
  photo: '/byamba-ochir.jpg',
  story: {
    mn: 'Олон хүнд амьтан нь гэр бүлийн гишүүнээс дутуугүй. Тийм амьтнаа алдсан хүнд яаж тусалж чадах вэ гэж бодож байгаад МӨР-ийг хийж эхэлсэн. Бүх амьтныг нэг дор хамрах нь хэт том ажил байсан тул Улаанбаатарын нохой, муур зэрэг тэжээвэр амьтнаас эхэллээ. Гацсан газар, санал байвал «Санал хүсэлт» товчоор надад бичээрэй.',
    en: 'For many people a pet is as dear as family. I started МӨР by asking how I could help someone who has lost one. Covering every kind of animal at once was too big a job, so I began with dogs, cats and other pets in Ulaanbaatar. If you get stuck or have an idea, write to me with the Feedback button.',
  },
};
