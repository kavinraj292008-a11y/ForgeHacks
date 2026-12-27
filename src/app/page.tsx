import { STEM_QUESTIONS } from "@/data/questions";
import { StudentHome } from "@/components/student-home";

export default function Home() {
  return <StudentHome questions={STEM_QUESTIONS} />;
}
