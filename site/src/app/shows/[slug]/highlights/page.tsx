import { showStatsRoute } from "@/show/show-stats-route";

const route = showStatsRoute("highlights");

export const generateStaticParams = route.generateStaticParams;
export const generateMetadata = route.generateMetadata;
export default route.Page;
