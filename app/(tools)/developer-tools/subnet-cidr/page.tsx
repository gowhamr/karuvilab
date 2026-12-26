import type { Metadata } from "next";
import { CATEGORIES } from "@/src/tool-registry";
import { ToolShell } from "@/components/ui/ToolShell";
import { generateToolMetadata } from "@/src/lib/seo";
import { LearningHub, LearningSection } from "@/src/components/els/LearningHub";
import { QuizWidget } from "@/src/components/els/QuizWidget";
import SubnetCidrClientWrapper from "./SubnetCidrClientWrapper";

const toolId = "subnet-cidr";
const cat = CATEGORIES.find((c) => c.id === "developer");

export const metadata: Metadata = generateToolMetadata(toolId);

export default function SubnetCidrPage() {
  return (
    <ToolShell
      title="Subnet, CIDR & IPv6 Calculator"
      description="Calculate IPv4/IPv6 CIDR blocks, split subnets, summarize IP ranges into minimal prefixes, and expand/compress IPv6 addresses locally with exact BigInt math."
      category={cat}
      toolId={toolId}
    >
      <SubnetCidrClientWrapper />

      <LearningHub title="CIDR Bitmasks, RFC 3021 /31 Links, and RFC 5952 IPv6 Compression">
        <LearningSection type="algorithm" title="Unsigned 32-bit IPv4 & 128-bit BigInt Math">
          <p>
            JavaScript bitwise operators operate on signed 32-bit integers, so shifting IPv4 values
            with the high bit set (like <code>192.168.1.1</code>) yields negative numbers unless
            normalized with <code>&gt;&gt;&gt; 0</code>. For 128-bit IPv6 addresses, IEEE 754
            floating-point <code>Number</code> loses precision past 53 bits, so{" "}
            <code>src/lib/subnet-cidr.ts</code> uses native <code>BigInt</code> throughout for exact
            network/last-address and block-size output.
          </p>
        </LearningSection>

        <LearningSection type="general" title="Special Prefixes: /31 and /32">
          <p>
            Traditional subnets reserve the first address (network) and last address (broadcast),
            leaving <code>2^(32-p) - 2</code> usable hosts. Under <strong>RFC 3021</strong>,{" "}
            <code>/31</code> point-to-point router links omit network/broadcast overhead so both
            addresses are usable, while <code>/32</code> represents a single host route.
          </p>
        </LearningSection>

        <LearningSection type="general" title="RFC 5952 IPv6 Canonical Compression">
          <p>
            RFC 5952 specifies compressing the longest contiguous run of two or more all-zero
            hextets into <code>::</code>, breaking ties in favor of the leftmost run, and rendering
            hex digits in lowercase without leading zeros.
          </p>
        </LearningSection>

        <QuizWidget
          questions={[
            {
              question: "How many usable host addresses does an RFC 3021 /31 IPv4 link provide?",
              options: ["0", "1", "2", "4"],
              correctIndex: 2,
              explanation:
                "RFC 3021 allows both addresses of a /31 prefix to be assigned on point-to-point router links without reserving network or broadcast addresses.",
            },
          ]}
        />
      </LearningHub>
    </ToolShell>
  );
}
