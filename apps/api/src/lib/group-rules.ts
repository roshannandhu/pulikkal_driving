// The Worker takes the group rules from their own subpath: the main entry of the shared package also holds the
// browser client, which the Worker's types refuse.
export { deriveGroupState, genderRequiredMessage } from '@pulikkal/shared/group-rules';
