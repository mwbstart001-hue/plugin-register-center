export class SemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease?: string;
  build?: string;

  constructor(version: string) {
    const parsed = SemVer.parseRaw(version);
    if (!parsed) {
      throw new Error(`Invalid semantic version: ${version}`);
    }
    this.major = parsed.major;
    this.minor = parsed.minor;
    this.patch = parsed.patch;
    this.prerelease = parsed.prerelease;
    this.build = parsed.build;
  }

  private static parseRaw(version: string): {
    major: number;
    minor: number;
    patch: number;
    prerelease?: string;
    build?: string;
  } | null {
    const semverRegex =
      /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

    const match = version.trim().match(semverRegex);
    if (!match) {
      return null;
    }

    return {
      major: parseInt(match[1], 10),
      minor: parseInt(match[2], 10),
      patch: parseInt(match[3], 10),
      prerelease: match[4] || undefined,
      build: match[5] || undefined,
    };
  }

  static parse(version: string): SemVer | null {
    const parsed = SemVer.parseRaw(version);
    if (!parsed) {
      return null;
    }

    const semver = Object.create(SemVer.prototype);
    semver.major = parsed.major;
    semver.minor = parsed.minor;
    semver.patch = parsed.patch;
    semver.prerelease = parsed.prerelease;
    semver.build = parsed.build;

    return semver;
  }

  static isValid(version: string): boolean {
    return SemVer.parse(version) !== null;
  }

  static compare(v1: string | SemVer, v2: string | SemVer): number {
    const sv1 = typeof v1 === 'string' ? new SemVer(v1) : v1;
    const sv2 = typeof v2 === 'string' ? new SemVer(v2) : v2;

    if (sv1.major !== sv2.major) {
      return sv1.major - sv2.major;
    }
    if (sv1.minor !== sv2.minor) {
      return sv1.minor - sv2.minor;
    }
    if (sv1.patch !== sv2.patch) {
      return sv1.patch - sv2.patch;
    }

    if (sv1.prerelease && !sv2.prerelease) {
      return -1;
    }
    if (!sv1.prerelease && sv2.prerelease) {
      return 1;
    }
    if (sv1.prerelease && sv2.prerelease) {
      const prereleaseCompare = SemVer.comparePrerelease(
        sv1.prerelease,
        sv2.prerelease,
      );
      if (prereleaseCompare !== 0) {
        return prereleaseCompare;
      }
    }

    return 0;
  }

  private static comparePrerelease(p1: string, p2: string): number {
    const parts1 = p1.split('.');
    const parts2 = p2.split('.');

    const maxLen = Math.max(parts1.length, parts2.length);

    for (let i = 0; i < maxLen; i++) {
      const part1 = parts1[i];
      const part2 = parts2[i];

      if (part1 === undefined && part2 === undefined) continue;
      if (part1 === undefined) return -1;
      if (part2 === undefined) return 1;

      const isNumeric1 = /^\d+$/.test(part1);
      const isNumeric2 = /^\d+$/.test(part2);

      if (isNumeric1 && isNumeric2) {
        const num1 = parseInt(part1, 10);
        const num2 = parseInt(part2, 10);
        if (num1 !== num2) {
          return num1 - num2;
        }
      } else if (!isNumeric1 && isNumeric2) {
        return 1;
      } else if (isNumeric1 && !isNumeric2) {
        return -1;
      } else {
        if (part1 !== part2) {
          return part1 < part2 ? -1 : 1;
        }
      }
    }

    return 0;
  }

  static sort(versions: string[]): string[] {
    return [...versions].sort((a, b) => SemVer.compare(a, b));
  }

  static sortDescending(versions: string[]): string[] {
    return [...versions].sort((a, b) => SemVer.compare(b, a));
  }

  static max(versions: string[]): string | null {
    if (versions.length === 0) return null;
    return versions.reduce((max, current) => {
      if (SemVer.compare(current, max) > 0) {
        return current;
      }
      return max;
    });
  }

  incrementMajor(): string {
    return `${this.major + 1}.0.0`;
  }

  incrementMinor(): string {
    return `${this.major}.${this.minor + 1}.0`;
  }

  incrementPatch(): string {
    return `${this.major}.${this.minor}.${this.patch + 1}`;
  }

  incrementPrerelease(identifier: string = 'alpha'): string {
    if (!this.prerelease) {
      return `${this.major}.${this.minor}.${this.patch}-${identifier}.0`;
    }

    const parts = this.prerelease.split('.');
    const lastPart = parts[parts.length - 1];

    if (/^\d+$/.test(lastPart)) {
      parts[parts.length - 1] = String(parseInt(lastPart, 10) + 1);
    } else {
      parts.push('0');
    }

    return `${this.major}.${this.minor}.${this.patch}-${parts.join('.')}`;
  }

  static increment(
    version: string,
    type: 'major' | 'minor' | 'patch' | 'prerelease' = 'patch',
    prereleaseIdentifier: string = 'alpha',
  ): string {
    const semver = new SemVer(version);
    switch (type) {
      case 'major':
        return semver.incrementMajor();
      case 'minor':
        return semver.incrementMinor();
      case 'patch':
        return semver.incrementPatch();
      case 'prerelease':
        return semver.incrementPrerelease(prereleaseIdentifier);
      default:
        return semver.incrementPatch();
    }
  }

  toString(): string {
    let result = `${this.major}.${this.minor}.${this.patch}`;
    if (this.prerelease) {
      result += `-${this.prerelease}`;
    }
    if (this.build) {
      result += `+${this.build}`;
    }
    return result;
  }

  toJSON(): string {
    return this.toString();
  }
}

export function bumpVersion(
  currentVersion: string,
  bumpType: 'major' | 'minor' | 'patch' | 'prerelease' = 'patch',
  prereleaseIdentifier?: string,
): string {
  if (!SemVer.isValid(currentVersion)) {
    throw new Error(`Invalid version: ${currentVersion}`);
  }
  return SemVer.increment(currentVersion, bumpType, prereleaseIdentifier);
}

export function getNextVersion(
  existingVersions: string[],
  bumpType: 'major' | 'minor' | 'patch' | 'prerelease' = 'patch',
  prereleaseIdentifier?: string,
): string {
  if (existingVersions.length === 0) {
    return '1.0.0';
  }

  const maxVersion = SemVer.max(existingVersions);
  if (!maxVersion) {
    return '1.0.0';
  }

  return bumpVersion(maxVersion, bumpType, prereleaseIdentifier);
}

export function compareVersions(v1: string, v2: string): number {
  return SemVer.compare(v1, v2);
}

export function isValidVersion(version: string): boolean {
  return SemVer.isValid(version);
}
