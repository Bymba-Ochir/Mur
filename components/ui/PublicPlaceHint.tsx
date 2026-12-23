import FieldHint from './FieldHint';

/** The place text is shown on the public listing, so warn before an exact home address is typed. */
export default function PublicPlaceHint({ id }: { id: string }) {
  return <FieldHint
    id={id}
    mn="Хороо, гудамж эсвэл ойролцоох танигдах газрыг бичнэ. Энэ нийтэд харагдана, байр, хашааны дугаараа бүү бичээрэй."
    en="Enter the khoroo, street or a nearby landmark. This is public, so leave out your building or house number."
  />;
}
