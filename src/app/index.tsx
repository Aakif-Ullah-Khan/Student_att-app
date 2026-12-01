import { Redirect, type Href } from "expo-router";
import { useAuth } from "@/context/auth-context";

export default function Index() {
  const { user, role, isTeacherApproved } = useAuth();

  if (!user) {
    return <Redirect href={"/login" as Href} />;
  }

  if (role === "admin") {
    return <Redirect href={"/admin-notice" as Href} />;
  }

  if (!isTeacherApproved) {
    return <Redirect href={"/pending-approval" as Href} />;
  }

  return <Redirect href={"/home" as Href} />;
}
