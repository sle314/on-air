import { bandStatsRoute } from "@/live/band-stats-route";

const route = bandStatsRoute("highlights");

export const generateStaticParams = route.generateStaticParams;
export const generateMetadata = route.generateMetadata;
export default route.Page;
